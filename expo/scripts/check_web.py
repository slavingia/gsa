"""Taps through the web build of the prototype as both sample people and reports anything that went wrong.

It serves ../prototype under /gsa/prototype/ (the address GitHub Pages uses), opens it in a headless browser at
phone size, drags the cards about, walks every flow, and prints the sounds each step started. It exits with an
error if the page logged a console error, a request failed, or something did not end up where it should.

    npm run export:web
    pip install playwright && playwright install chromium
    python3 scripts/check_web.py [--shots DIR] [--case demo]

Pass --shots to keep screenshots. Run --help to list the available cases.
"""
from __future__ import annotations

import argparse
import base64
import csv
import io
import json
import os
import subprocess
import shutil
import re
import sys
import tempfile
import time
import urllib.request
import zlib
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Error as PlaywrightError, Locator, Page, expect, sync_playwright

if __package__:
    from . import qr_read, sealed_verify
    from .serve_wallet import BUILD, WALLET, wallet_server
else:
    import qr_read
    import sealed_verify
    from serve_wallet import BUILD, WALLET, wallet_server


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    # The app asks for some twenty sounds at once. The default queue of five waiting connections overflows on a
    # busy machine, and the refused ones show up as failed requests that are no fault of the app.
    request_queue_size = 128


@contextmanager
def running(server):
    with server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            thread.join()


@contextmanager
def serve():
    with tempfile.TemporaryDirectory(prefix="wallet-") as root:
        os.mkdir(os.path.join(root, "gsa"))
        os.symlink(BUILD, os.path.join(root, "gsa", "prototype"))
        with running(Server(("127.0.0.1", 0), partial(Handler, directory=root))) as origin:
            yield origin + "/gsa/prototype/"


# Names each decoded sound after the file it came from, and logs every time one is started.
SOUND_SPY = r"""
(() => {
  const from = new WeakMap();
  const ab = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = function () { const url = this.url; return ab.call(this).then((b) => { from.set(b, url); return b; }); };
  const proto = window.OfflineAudioContext && OfflineAudioContext.prototype;
  if (proto) {
    const decode = proto.decodeAudioData;
    proto.decodeAudioData = function (data, ...rest) {
      const url = from.get(data) || '';
      return decode.call(this, data, ...rest).then((buf) => { buf.__name = (url.split('/').pop() || '').split('.')[0]; return buf; });
    };
  }
  window.__sfx = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) { window.__sfx.push((this.buffer && this.buffer.__name) || '?'); return start.apply(this, a); };
})();
"""


CARDS = {
    "passport": "U.S. Passport, Department of State",
    "license": "Driver’s license, ",
    "family": "Family, ",
    "veteran": "Veteran, Department of Veterans Affairs",
    "employee": "Federal employee, Internal Revenue Service",
    "cac": "Common Access Card, Department of Defense",
    "refund": "Tax refund, IRS",
    "parks": "National parks pass, National Park Service",
    "medicaid": "Utah Medicaid, DWS",
    "income": "Income proof, IRS",
    "itin": "Taxpayer ID, Internal Revenue Service",
}


# The IDs are in Login. Every other card is in America.
IDS = ("passport", "license", "veteran", "employee", "cac", "itin")

# Which tab lists each row. Everything not named here is a request or a form, on Forms.
ROWS = {
    **dict.fromkeys(("TSA checkpoint", "Coming home", "Your phone’s wallet", "Prove your age", "Prove you are a citizen", "Prove you served",
                     "Car rental app", "Airline app", "Airline check-in", "Show your federal ID", "Show your CAC", "Prove your taxpayer ID"), "Show"),
    **dict.fromkeys(("Find benefits", "Your proofs", "Proof of income", "Utah Medicaid review", "Utah Medicaid", "Prove you’re married",
                     "Show your parks pass", "Tax refund", "A tax return in your name", "2026 federal tax return"), "Benefits"),
}


class Phone:
    """The phone page, seen the way a person sees it: whatever is looked for is looked for in the app that is open.

    Each app runs in a frame of its own. The mouse, the keyboard, the clock and the size belong to the phone. `shell` is
    the phone itself: its home screen, the App Clip card, and the banners it lays over an app.
    """

    FRONT = "document.documentElement.dataset.front"
    INSIDE = {"get_by_text", "get_by_role", "get_by_label", "get_by_test_id", "locator", "evaluate", "wait_for_function", "url", "fill", "add_script_tag"}

    def __init__(self, page: Page):
        self.shell = page

    def front(self):
        try:
            return self.shell.evaluate(self.FRONT) or None
        except PlaywrightError:  # The page is on its way to another one.
            self.shell.wait_for_load_state()
            return self.shell.evaluate(self.FRONT) or None

    def running(self, name=None):
        """The frame of an app, or of the one that is open. The phone itself when none is."""
        name = name or self.front()
        if not name:
            return self.shell.main_frame
        return self.shell.wait_for_selector(f'.app[data-app="{name}"] iframe', state="attached").content_frame()

    def __getattr__(self, name):
        return getattr(self.running() if name in self.INSIDE else self.shell, name)

    def goto(self, url, **options):
        response = self.shell.goto(url, **options)
        self.settled()
        return response

    def reload(self, **options):
        self.shell.reload(**options)
        self.settled()

    def settled(self):
        """The app the phone opened with has loaded. A page that is not the phone has nothing to wait for."""
        if not self.shell.locator("#phone").count():
            return
        self.shell.wait_for_function(f"{self.FRONT} !== undefined")
        name = self.front()
        if name:
            self.opened(name)

    def opened(self, name):
        self.shell.wait_for_function(f"{self.FRONT} === '{name}'")
        frame = self.running(name)
        frame.wait_for_url(lambda url: f"/{name}/" in url)
        self.shell.locator(f'.app.ready[data-app="{name}"]').wait_for()
        self.shell.locator(f'.app[data-app="{name}"] iframe').focus()


class Wallet:
    def __init__(self, page: Page | Phone, url: str, shots: Path | None):
        page = page if isinstance(page, Phone) else Phone(page)
        self.page = page
        self.shell = page.shell
        self.url = url
        self.shots = shots
        self.count = 0
        self.errors = []
        self.failed = []
        page.on("console", lambda m: m.type == "error" and self.errors.append(m.text[:240]))
        page.on("pageerror", lambda e: self.errors.append("uncaught: " + str(e)[:240]))
        page.on("response", lambda r: r.status >= 400 and self.failed.append((r.status, r.url)))
        page.on("requestfailed", lambda r: self.failed.append((r.failure, r.url)))
        page.set_default_timeout(8000)
        page.add_init_script(SOUND_SPY)
        page.add_init_script(CAMERA_SPY)

    def start(self, height=844, app="america"):
        self.page.set_viewport_size({"width": 390, "height": height})
        self.page.goto(self.url + ("?start=home" if app == "america" else "?start=verified"))
        self.landed()
        self.page.evaluate("document.fonts.ready.then(() => null)")
        self.page.wait_for_timeout(1200)

    @staticmethod
    def visible(locator: Locator):
        return locator.locator("visible=true").last

    def across(self, find):
        """Waits for something in the app that is open, looking again if another app comes to the front meanwhile."""
        for wait in [1000] * 7 + [2000]:
            try:
                found = self.visible(find())
                found.wait_for(timeout=wait)
                return found
            except PlaywrightError as error:
                missing = error
        raise missing

    def tap(self, text, wait=100):
        self.across(lambda: self.page.get_by_text(text, exact=True)).click()
        self.page.wait_for_timeout(wait)

    def landed(self):
        """The tabs of either app are up."""
        self.page.locator("#tab-Home, #tab-IDs").first.wait_for()

    def home(self, wait=100):
        """The first tab of whichever app is open."""
        self.page.locator("#tab-Home, #tab-IDs").click()
        self.page.wait_for_timeout(wait)

    def app(self, name):
        """Opens an app from its icon. America asks for a sign-in the first time, and Login gives it one."""
        if self.page.front() == name or not self.shell.locator("#phone").count():
            return  # Already open, or an app on its own in the browser with no phone around it.
        self.shell.evaluate("name => window.openApp(name)", name)
        self.page.opened(name)
        if name == "america":
            asked = self.page.get_by_label("Continue with Login.gov")
            self.page.locator("#tab-Home").or_(asked).first.wait_for()
            if asked.count():
                asked.click()
                self.page.opened("america" if self.page.front() == "america" else "login")
                self.shell.wait_for_function(f"{Phone.FRONT} === 'america'")
        self.page.get_by_text("Hold to choose a person").wait_for(state="detached")
        self.page.wait_for_timeout(500)

    def go_back(self, name):
        """The way back the phone draws in its status bar when one app opened another."""
        self.shell.locator("#back").click()
        self.page.opened(name)
        self.page.wait_for_timeout(500)

    def banner(self, text):
        """A notification the phone lays over whichever app is open."""
        return self.shell.locator("#banners").get_by_role("button", name=text)

    def person(self):
        self.app("login")
        self.home()
        self.tap_label("Verified person. Name")

    def section(self, name, wait=100):
        """A tab, in the app that has it."""
        self.app("login" if name in ("IDs", "Show") else "america")
        self.page.locator(f"#tab-{name}").click()
        self.page.wait_for_timeout(max(wait, 150))

    def open(self, row, wait=100):
        """A row on one of the tabs, wherever the two apps keep it."""
        self.section(ROWS.get(row, "Forms"))
        self.tap(row, wait)

    def tap_label(self, label, wait=100, card=False, exact=False):
        self.across(lambda: self.page.get_by_label(label, exact=exact)).click(position={"x": 90, "y": 18} if card else None)
        self.page.wait_for_timeout(max(wait, 180) if card else wait)

    def key_button(self, name, key="Enter"):
        target = self.page.get_by_role("button", name=name, exact=True)
        expect(target).to_be_visible()
        for _ in range(16):
            if target.evaluate("el => el === document.activeElement"):
                break
            self.page.keyboard.press("Tab")
        expect(target).to_be_focused()
        clear = target.evaluate("""el => {
            const edge = el.getBoundingClientRect()
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
            for (let n; n = walker.nextNode();) {
                if (!n.data.trim() || n.parentNode.closest('svg')) continue
                const text = document.createRange()
                text.selectNodeContents(n)
                const r = text.getBoundingClientRect()
                if (Math.min(r.x - edge.x, edge.right - r.right, r.y - edge.y, edge.bottom - r.bottom) < 7) return false
            }
            return true
        }""")
        self.expect(f"room for the focus ring on {name}", clear, True)
        self.page.keyboard.press(key)
        self.page.wait_for_timeout(150)

    def card(self, name):
        app = "login" if name in IDS else "america"
        if self.page.front() != app:
            self.app(app)
            self.home()  # It may have been left on another tab.
        self.tap_label(CARDS[name], card=True)

    def see(self, text):
        self.across(lambda: self.page.get_by_text(text, exact=False))

    def in_view(self, text, one_line=False):
        label = self.visible(self.page.get_by_text(text))
        expect(label, f"{text} fits on screen").to_be_in_viewport(ratio=1)
        if one_line:
            lines = label.evaluate("""element => Math.round(
                element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight)
            )""")
            self.expect(f"{text} on one line", lines, 1)

    def step(self, name, settle=0, marked=False):
        if settle and (self.shots or settle >= 700):
            self.page.wait_for_timeout(settle)
        copy = self.page.locator('[role="region"]:not([inert]), [role="tabpanel"]:not([inert])').evaluate_all(
            "els => els.map(el => el.innerText).join(' ').toLowerCase()"
        )
        if marked:
            self.expect(f"{name} marks the sample", "concept, sample data" in copy, True)
            copy = copy.replace("concept, sample data", "")
        extras = [term for term in ("sample", "simulated", "test key", "this demo", "prototype", "proposed") if term in copy]
        self.expect(f"{name} does not call itself a sample", extras, [])
        fields = self.page.locator('input:visible, textarea:visible, [contenteditable="true"]:visible')
        self.expect(f"{name} asks for no personal details", fields.count(), 0)
        unnamed = self.page.locator('[role="button"], [role="radio"], [role="switch"], [role="tab"]').evaluate_all(
            "items => items.filter(item => !item.ariaLabel?.trim() && !item.textContent.trim()).length"
        )
        self.expect(f"{name} has named controls", unnamed, 0)
        sounds = self.page.evaluate("window.__sfx.splice(0)")
        print(f"{name:34s} {', '.join(sounds) or '-'}", flush=True)
        if self.shots:
            self.count += 1
            self.page.screenshot(path=self.shots / f"{self.count:02d}-{name.replace(' ', '-')}.png")

    def box(self, label):
        return self.visible(self.page.get_by_label(label, exact=False)).bounding_box()

    def held(self, label):
        return self.visible(self.page.get_by_label(label, exact=False)).count() > 0

    def order(self):
        """The cards from back to front, once they have stopped moving."""
        tops = None
        for _ in range(20):
            before, tops = tops, {name: self.box(label)["y"] for name, label in CARDS.items() if self.held(label)}
            if tops == before or not tops:
                break
            self.page.wait_for_timeout(80)
        return sorted(tops, key=tops.get)

    def check_strips(self, minimum):
        boxes = [self.box(CARDS[key]) for key in self.order()]
        height = min(box["height"] for box in boxes)
        separation = min(b["y"] - a["y"] for a, b in zip(boxes, boxes[1:]))
        self.expect(f"{len(boxes)} strips at least {minimum} high", min(height, separation) >= minimum, True)

    def drag(self, label, dx, dy, steps=14):
        page = self.page
        b = self.box(label)
        x, y = b["x"] + 90, b["y"] + 16
        page.mouse.move(x, y)
        page.mouse.down()
        page.wait_for_timeout(120)
        for i in range(1, steps + 1):
            page.mouse.move(x + dx * i / steps, y + dy * i / steps)
            page.wait_for_timeout(30)
        page.wait_for_timeout(250)
        page.mouse.up()
        page.wait_for_timeout(900)

    def expect(self, what, got, want):
        if got != want:
            self.errors.append(f"{what}: expected {want}, got {got} at {self.page.url}")

    def at(self, path):
        return self.page.url.split("?")[0].rstrip("/").endswith(tuple(f"/prototype/{app}{path}" for app in ("login", "america", "irs")))


def refund(w: Wallet, name, amount, bank, kind, mask):
    page = w.page
    card = f"Tax refund, IRS · {amount} · "
    w.expect(f"{name} has a refund waiting", w.held(card + "Claim"), True)
    w.tap_label(card, card=True)
    w.see(f"IRS refund · {amount}")
    w.see("Verified payee")
    w.see(name)
    w.see("Verified by Login.gov · IAL2")
    w.see("No instant deposits")
    choices = page.get_by_role("radio")
    w.expect("only eligible banks are choices", choices.count(), 2)
    w.expect("the unavailable bank is not selectable", page.get_by_role("radio", name="Larkspur Row Bank").count(), 0)
    w.expect("no account picked for you", page.get_by_role("radio", checked=True).count(), 0)
    choices.first.click()
    w.tap_label("Back")
    w.expect("leaving before approval keeps the claim", w.held(card + "Claim"), True)
    w.tap_label(card, card=True)
    w.see("Approve deposit")
    choices.last.click()
    w.tap(bank)
    w.expect("selected deposit account", page.get_by_role("radio", name=bank, checked=True).count(), 1)
    page.set_viewport_size({"width": 390, "height": 664})
    w.see("Your 2025 refund is in your name")
    for detail in ("No instant deposits", "Login.gov never holds or moves it", "Instant deposits are final"):
        w.in_view(detail)
    page.set_viewport_size({"width": 390, "height": 844})
    w.see("Federal Reserve’s FedNow Service")
    w.step(f"{name} chooses a bank", 600)
    w.tap(f"Approve {amount} to {mask}", wait=50)
    w.see("Sending your refund")
    w.see("Treasury’s Fiscal Service")
    w.see("Federal Reserve’s FedNow Service")
    for answer, following in [("Approved", "Sent"), ("Sent", "Received")]:
        w.see(answer)
        w.expect(f"{answer} before {following}", w.visible(page.get_by_text(following, exact=True)).count(), 0)
    w.see("Received")
    w.expect("the bank’s answer completes the refund", w.visible(page.get_by_text("On its way")).count(), 0)
    w.see("Deposited")
    w.see(f"{amount} is available now in {kind} {mask}.")
    w.step(f"{name} gets the refund", 700)
    w.tap("Done")
    w.expect("Done returns to the wallet", w.at(""), True)
    w.expect("the card confirms the deposit", w.held(card + "Deposited"), True)
    w.tap_label(card, card=True)
    w.see("Deposited")
    w.see(f"{kind} {mask}")
    w.expect("no second approval on the receipt", page.get_by_role("button", name="Approve").count(), 0)
    w.tap("Done")
    w.tap("Activity")
    w.see(f"{amount} to {bank} · {kind} {mask}")
    w.expect("one deposit in Activity", page.get_by_text("IRS tax refund", exact=True).count(), 1)
    w.expect("it cannot be revoked", page.get_by_label("End sharing with IRS tax refund").count(), 0)
    w.step(f"{name} sees the deposit in Activity", 600)
    w.home()


def access_cases(w: Wallet):
    page = w.page
    w.start()
    w.card("refund")
    w.tap("Chase")
    w.tap("Approve $1,284 to •••• 0148", wait=30)
    w.tap_label("Back", wait=80)
    w.tap("Activity", wait=80)
    w.tap_label("End sharing with Medicare.gov", wait=300)
    w.see("Nothing is shared right now")
    w.see("$1,284 to Chase · Checking •••• 0148")
    page.wait_for_timeout(4600)
    undo = page.get_by_role("button", name="Undo")
    w.expect("Undo stays reachable", undo.count(), 1)
    w.expect("Undo target", undo.bounding_box()["height"] >= 44, True)
    w.tap("Undo")
    w.see("$1,284 to Chase · Checking •••• 0148")
    w.expect("Undo restores only the ended share", w.held("End sharing with Medicare.gov"), True)
    w.step("a deposit arrives during Undo")
    w.tap_label("End sharing with Medicare.gov", wait=20)
    w.open("Let someone act for you")
    w.expect("Undo ends on leaving Activity", w.held("Undo"), False)
    w.expect("ending a caregiver link removes it", page.get_by_text("Elena Rivera", exact=True).count(), 0)
    w.tap("Let someone act for you")
    w.tap("Ask Alex to accept")
    w.see("Alex accepted")
    w.tap("Done")
    w.expect("delegate Done returns to Delegates", w.at("/delegates"), True)
    w.tap("Let someone act for you")
    w.see("Already acts for you at VA")
    w.expect("no second grant for Alex", w.held("Ask Alex to accept"), False)
    w.tap("No end")
    w.tap("Ask Morgan to accept")
    w.see("Morgan accepted")
    w.tap_label("Close")
    w.see("VA · until you end it")
    w.expect("both grants are active", page.get_by_role("button", name="End access for").count(), 2)
    w.tap_label("Back")
    w.tap("Activity")
    w.tap("End all")
    w.see("Nothing is shared right now")
    w.tap("Undo")
    w.see("Morgan Lee acts for you")
    w.home()
    w.section("Forms")
    w.see("2 acting for you")
    w.step("two distinct delegates restored")
    w.tap("Activity")
    grant = "End access for Alex Rivera"
    w.tap_label(grant, wait=0)
    w.tap("Undo", wait=400)
    w.expect("a fast Undo leaves the grant intact", w.held(grant), True)
    w.expect("ending and restoring does not collapse the row", w.box(grant)["height"], 44)
    w.home()

    for i in range(2):
        w.card("license")
        w.tap_label("Add to your phone’s wallet")
        w.tap("Apple Wallet", wait=60)
        w.see("Adding the copy")
        w.see("Utah DLD issued it today")
        w.tap("Done")
        w.tap_label("Back")
        w.tap("Activity")
        end = "End sharing with Apple Wallet for Driver’s license"
        w.expect("one active phone copy", page.get_by_label(end).count(), 1)
        w.tap_label(end, wait=400)
        w.expect("the active copy is gone", w.held(end), False)
        w.expect("each returned copy keeps its own history", page.get_by_text("Issued by Utah DLD · ended today", exact=True).count(), i + 1)
        w.home()
    w.step("copy reissued and ended again")


def request_cases(w: Wallet):
    page = w.page
    w.start()
    w.open("Tax preparer app")
    w.tap_label("Close")
    w.expect("closing defers the request", w.held("Tax preparer app. Asks"), True)
    w.tap("Tax preparer app")
    w.tap("Decline")
    w.expect("declining clears the request", w.held("Tax preparer app. Asks"), False)
    w.open("Car rental app")
    w.tap("Decline")
    w.open("Trump Accounts")
    w.tap("Decline")
    w.tap("Service dates from Defense")
    w.tap("Decline")
    w.expect("service request declined", w.held("Veterans Affairs. Service dates"), False)
    w.tap("Activity")
    w.see("Service dates from Defense · Dec 13, 2026")
    w.expect("declines log no records", page.get_by_text("Nothing shared", exact=True).count(), 3)
    w.expect("declining grants no access", w.held("End sharing with Tax preparer app"), False)
    w.home()
    w.card("license")
    w.see("Nothing shared.")
    w.tap_label("Back")
    w.card("family")
    w.see("You can still claim this account.")
    w.tap("Claim")
    w.tap("Approve and claim")
    w.see("Done")
    w.tap_label("Close", wait=1600)
    w.expect("closing after approval stays in Family", w.at("/family"), True)
    w.expect("the approved claim sticks", page.get_by_text("Claim", exact=True).count(), 0)
    w.tap_label("Back")
    w.tap("Activity")
    w.expect("only the successful retry shares records", page.get_by_text("Identity, authority for Mia, SSN", exact=True).count(), 1)
    w.step("defer, decline and claim later")
    w.home()
    reset_refund(w, "$1,284")
    w.open("Tax preparer app")
    w.tap_label("Share Wage statements, 2026")
    w.tap("Approve 4 items")
    w.see("Done")
    w.tap("Done", wait=1500)
    w.expect("Done does not pop the next screen", w.at("/forms"), True)
    w.tap("Activity")
    w.see("AGI, IP PIN, dependents, wage statements")
    w.expect("the preparer is active", w.held("End sharing with Tax preparer app"), True)
    w.home()
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    w.open("Airline app")
    w.tap("Decline")
    w.tap("Airline check-in")
    w.tap("Decline")
    w.open("Active duty status from Defense")
    w.tap("Decline")
    w.expect("active duty request declined", w.held("Department of Education. Active duty"), False)
    w.tap("Activity")
    w.see("Active duty status from Defense · Dec 13, 2026")
    w.expect("America logs only its own refusal", page.get_by_text("Nothing shared", exact=True).count(), 1)
    w.expect("Jordan’s return is gone", w.held("End sharing with Tax preparer app"), False)
    w.home()
    w.card("cac")
    w.see("Nothing shared.")
    w.expect("no second airline request", w.held("Share your traveler number"), False)
    w.tap_label("Back")
    w.card("passport")
    w.in_view("Check-in declined")
    w.in_view("Nothing shared.")
    w.in_view("Coming home")
    w.expect("no second check-in request", w.held("Airline check-in"), False)
    w.tap_label("Back")
    reset_refund(w, "$640")
    w.section("Show")
    w.expect("both airline requests are back", page.get_by_role("button", name="Airline").count(), 2)
    w.step("four records and two airline declines")


def proof_cases(w: Wallet):
    page = w.page
    page.clock.install()
    w.start()

    def check(title, button="Show a code"):
        w.tap(button)
        w.see("Tap to renew.")
        w.tap("See what they see")
        w.see(f"{title} confirmed")

    def leave(path):
        w.tap("Done")
        w.expect(f"Done returns to {path}", w.at(path), True)

    w.open("Show your federal ID")
    w.tap_label("Show my agency")
    w.tap_label("Show my photo")
    w.tap_label("Show my name")
    check("Federal employee")
    w.see("Verified by a federal agency")
    w.see("Jordan Rivera")
    w.see("Not sent: agency, photo, job title")
    w.expect("no photo when turned off", page.get_by_text("Match the photo").count(), 0)
    leave("/employee")
    w.tap_label("Back")
    w.expect("federal ID returns to Show", w.at("/show"), True)
    w.tap("Prove you served")
    w.tap_label("Show my photo")
    w.tap_label("Show my name")
    check("Veteran status")
    w.see("Jordan Rivera")
    w.see("Not sent: photo, service record")
    leave("/veteran")
    w.tap_label("Back")
    w.tap("Prove you are a citizen")
    check("U.S. citizen")
    w.see("Not sent: passport number, birth date")
    leave("/passport")
    w.tap("Identity")
    check("Passport holder")
    w.see("04/12/1988")
    leave("/passport")
    w.tap("Whole page")
    check("U.S. passport")
    w.see("14 MAR 2033")
    leave("/passport")
    w.tap_label("Back")
    w.step("proofs started from Show")
    w.home()
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    page.wait_for_timeout(1900)
    w.card("license")
    w.see("Casey Whitfield")
    w.tap("Driving")
    check("Licensed to drive")
    w.see("Casey Whitfield")
    leave("/license")
    w.tap("Whole card")
    check("Driver’s license")
    w.see("Casey Whitfield")
    w.see("642 Foxmere Rd, Cary, NC 27513")
    leave("/license")
    w.tap_label("Add to your phone’s wallet")
    w.see("Casey Whitfield")
    w.tap("Done")
    w.tap_label("Back")
    w.open("Show your CAC")
    check("Common Access Card", "Show at a checkpoint")
    w.see("Casey Morgan")
    w.see("Not sent: DoD ID number")
    leave("/cac")
    w.tap_label("Show my DoD ID number")
    check("Common Access Card", "Show at a checkpoint")
    w.see("1036847259")
    w.see("Not sent: rank, unit")
    leave("/cac")
    w.tap_label("Back")
    w.step("old license and current military ID")
    w.app("america")
    w.home()
    w.tap("Add a credential or relationship")
    w.tap("A card from an agency")
    w.see("Military Annual Pass")
    w.tap("Add the pass")
    w.see("Free each year")
    check("Parks pass")
    w.see("Not sent: name, how you qualified")
    leave("/parks")
    w.tap("Whole pass")
    check("National parks pass")
    w.see("Military Annual Pass")
    w.see("12 / 2027")
    leave("/parks")
    w.tap_label("Back")
    w.open("Show your parks pass")
    w.tap_label("Back")
    w.open("Prove your age")
    check("Over 21")
    page.clock.fast_forward(61000)
    w.see("Code expired")
    w.expect("an expired check hides the photo", page.get_by_text("Match the photo").count(), 0)
    w.expect("an expired check no longer confirms", page.get_by_text("Over 21 confirmed").count(), 0)
    leave("/license")
    w.tap_label("Back")
    w.step("annual pass and expired code")


def family_cases(w: Wallet):
    page = w.page
    w.start()
    w.card("family")
    w.tap_label("Sam Rivera, Social Security card")
    w.see("Sam’s card")
    w.see("Social Security number")
    w.see("Hidden")
    w.tap("Done")
    w.expect("Sam’s card returns to Family", w.at("/family"), True)
    w.tap_label("Sam Rivera, Trump Account")
    w.see("Sam’s account")
    w.see("Who can manage it")
    w.tap_label("Back")
    w.tap_label("Mia Rivera, Social Security card")
    w.see("Mia’s card")
    w.tap("Done")
    w.tap_label("Mia Rivera, Trump Account")
    w.tap_label("Close")
    w.expect("cancel returns to Family", w.at("/family"), True)
    w.tap("Add a child")
    w.tap("Agree and check records")
    w.tap_label("Close")
    w.expect("closing the records check adds no child", page.get_by_text("Leo Rivera", exact=True).count(), 0)
    w.tap_label("Back")
    w.open("Trump Accounts")
    w.tap("Approve and claim")
    w.see("Done")
    w.tap("Done")
    w.expect("a request from Forms returns there", w.at("/forms"), True)
    w.tap("Let someone act for you")
    w.tap("Sam and Mia")
    w.tap_label("Mia Rivera, Trump Account")
    w.see("Mia’s account")
    w.tap("Done")
    w.tap_label("Back")
    w.expect("the children row returns to Delegates", w.at("/delegates"), True)
    w.tap_label("Back")
    w.home()
    w.tap("Add a credential or relationship")
    w.tap("A child")
    w.tap("Agree and check records")
    w.see("Add Leo to Family")
    w.tap("Add Leo to Family")
    w.tap_label("Leo Rivera, Social Security card")
    w.see("Leo’s card")
    w.tap("Done")
    w.expect("the new card returns to the confirmation", w.at("/child-done"), True)
    w.tap("See your family")
    w.see("Leo Rivera")
    w.tap("Done")
    w.expect("Family opened from Add closes to Wallet", w.at(""), True)
    w.tap("Add a credential or relationship")
    w.tap("A child")
    w.expect("the existing child opens Family", w.at("/family"), True)
    w.expect("no more children offered", w.held("Add a child"), False)
    w.tap("Done")
    w.step("each child’s own cards")

    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    w.tap("Add a credential or relationship")
    w.tap("A child")
    w.tap("Agree and check records")
    w.see("Add Avery to Family")
    w.tap("Add Avery to Family")
    w.tap("See your family")
    w.tap_label("Avery Morgan, Social Security card")
    w.see("Avery’s card")
    w.see("Casey Morgan")
    w.tap("Done")
    w.tap("Done")
    w.expect("Avery’s Family returns to Wallet", w.at(""), True)
    reset_refund(w, "$640")
    w.expect("a fresh Casey wallet has no children", w.held(CARDS["family"]), False)
    w.step("Casey opens Avery’s card")


def reset_refund(w: Wallet, amount):
    page = w.page
    w.home()
    w.tap_label("Account and settings")
    w.tap("Start over")
    w.landed()
    w.step("started over", 2000)
    w.app("america")
    w.expect("starting over restores the refund", w.held(f"Tax refund, IRS · {amount} · Claim"), True)
    w.tap("Activity")
    w.see("Active")
    w.expect("starting over removes the deposit", page.get_by_text("IRS tax refund", exact=True).count(), 0)
    w.home()


def demo(w: Wallet):
    prove_utah(w)
    irs(w)
    w.step("America opens")
    w.app("login")
    order = w.order()
    w.expect("Jordan's IDs", order, ["passport", "license", "veteran", "employee"])
    move_cards(w, order)
    w.app("america")
    given = w.order()
    w.expect("what agencies gave Jordan", given, ["family", "refund"])
    refund(w, "Jordan Rivera", "$1,284", "Wells Fargo", "Savings", "•••• 0726")
    disclosures(w)
    address_and_family(w)
    add_and_delegate(w, given)
    sharing(w)
    second_wallet(w, order, given)


def move_cards(w: Wallet, start):
    page = w.page
    w.drag(CARDS["license"], 12, 78)
    w.step("license carried down")
    w.expect("after carrying the license down", w.order(), ["passport", "veteran", "license", "employee"])
    w.drag(CARDS["license"], -8, -78)
    w.step("license carried back")
    w.expect("after carrying the license back", w.order(), start)
    w.drag(CARDS["license"], 6, -60)
    w.step("license carried up one place")
    w.expect("after carrying the license up", w.order(), ["license", "passport", "veteran", "employee"])
    w.expect("a card moved inside the pocket does not open", w.at(""), True)
    w.drag(CARDS["license"], 0, 78)
    w.step("and put back")
    w.expect("after putting the license back", w.order(), start)
    w.drag(CARDS["veteran"], 16, -330, steps=20)
    w.see("They will see")
    w.step("Veteran carried out of the pocket", 600)
    w.tap_label("Back")
    w.step("back, and it goes home", 700)
    w.expect("after carrying Veteran out and coming back", w.order(), start)
    w.drag(CARDS["license"], 10, -300, steps=20)
    w.see("Worked out from your birth date")
    w.step("license carried out of the pocket", 600)
    w.expect("a card carried out of the pocket opens", w.at("/license"), True)
    w.tap_label("Back")
    w.step("back, and it goes home", 700)
    w.expect("after carrying the license out and coming back", w.order(), start)

    c = w.box("Verified person. Name Jordan Rivera")
    page.mouse.move(c["x"] + c["width"] * 0.8, c["y"] + c["height"] * 0.3)
    page.mouse.down()
    for i in range(1, 9):
        page.mouse.move(c["x"] + c["width"] * (0.8 - 0.07 * i), c["y"] + c["height"] * (0.3 + 0.05 * i))
        page.wait_for_timeout(30)
    page.mouse.up()
    page.wait_for_timeout(600)
    w.expect("leaning the big card does not open it", w.at(""), True)
    w.step("big card leaned")


def disclosures(w: Wallet):
    page = w.page
    w.card("license")
    w.see("Worked out from your birth date")
    w.step("license", 900)
    w.tap("Driving")
    w.see("Licensed to drive")
    w.tap("Whole card")
    w.see("License number and class")
    w.tap("Age")
    w.step("license, each amount", 500)
    w.tap("Show a code")
    w.see("Yes or no, photo only")
    w.tap_label("QR code")
    w.step("code, renewed by hand", 500)
    w.tap("See what they see")
    w.see("Over 21 confirmed")
    w.see("Not sent: birth date")
    w.step("what the checker sees", 900)
    w.tap("In a browser")
    w.see("Opened in the checker’s browser")
    w.see("login.gov")
    w.step("the same in a browser", 400)
    w.tap("Done")
    w.expect("Done returns to the license", w.at("/license"), True)

    w.tap_label("Add to your phone’s wallet")
    w.see("Not added")
    w.step("phone wallets", 600)
    w.tap("Apple Wallet", wait=1500)
    w.see("Utah DLD issued it today")
    w.step("a copy in Apple Wallet", 500)
    w.tap("Done")
    w.see("Worked out from your birth date")
    w.expect("the button says the card has a copy", w.visible(page.get_by_label("In your phone’s wallet. Add to another")).count(), 1)
    w.tap("Car rental app")
    w.see("Wants to know that you may drive")
    w.step("rental request", 600)
    w.tap("Approve and share", wait=3600)
    w.see("You answered today")
    w.step("rental approved", 600)
    w.tap_label("Back")
    w.card("passport")
    w.see("Checked with the State Department today")
    w.step("passport", 900)
    w.tap("Identity")
    w.tap("Whole page")
    w.see("Passport number and expiry")
    w.tap("Show a code")
    w.see("The whole photo page")
    w.see("New code in")
    w.step("passport, whole page code", 500)
    w.tap("Done")
    w.tap_label("Back")


def address_and_family(w: Wallet):
    page = w.page
    w.person()
    w.see("Matches Social Security")
    w.step("verified person", 900)
    w.tap("Change your current address")
    w.see("Where you live")
    w.step("new address", 600)
    w.tap("Send the letter")
    w.see("Letter sent today")
    w.step("letter sent", 600)
    w.tap("Confirm with the letter")
    w.see("Change your current address")
    w.step("address confirmed", 600)
    w.expect("the new address is the current one", w.visible(page.get_by_text("68 Elkstone Dr, Ogden, UT 84403", exact=True)).count(), 0)
    w.tap_label("Back")

    w.card("family")
    w.see("One card for all your children")
    w.step("family", 900)
    w.tap("Claim")
    w.see("Treasury asks who you are")
    w.step("claim request", 600)
    w.tap_label("Share Your identity")
    blocked = page.get_by_role("button", name="Approve and claim", disabled=True)
    blocked.click(force=True)
    page.wait_for_function("window.__sfx.includes('nope')", timeout=1500)
    w.expect("no claim with a missing item", w.at("/claim"), True)
    w.step("approve while blocked")
    w.tap_label("Share Your identity")
    w.tap("Approve and claim", wait=3200)
    w.see("Add a child")
    w.step("claim approved", 900)
    w.tap("Add a child")
    w.see("Child’s information")
    w.step("about the child", 600)
    w.tap("Agree and check records")
    w.see("Add Leo to Family")
    w.step("records checked", 400)
    w.tap("Add Leo to Family")
    w.see("Leo is in your wallet")
    w.step("child added", 1600)
    w.tap("See your family")
    w.see("Leo Rivera")
    w.step("family, with Leo", 900)
    w.expect("back on the Family card", w.at("/family"), True)
    w.tap_label("Back")
    w.step("wallet counts the new cards", 600)
    w.expect("the Family card counts three", w.held("Family, 3 children"), True)

    w.card("veteran")
    w.see("They will see")
    w.step("veteran", 900)
    w.tap("Show a code")
    w.see("Tap to renew.")
    w.step("veteran code", 500)
    w.tap("See what they see")
    w.see("Veteran status confirmed")
    w.step("what the checker sees", 900)
    w.tap("Done")
    w.expect("Done returns to Veteran", w.at("/veteran"), True)
    w.tap_label("Back")
    w.card("employee")
    w.see("Checked with your agency")
    w.step("federal employee", 900)
    w.tap_label("Back")
    w.app("america")


def add_and_delegate(w: Wallet, start):
    w.tap("Add a credential or relationship")
    w.see("A card from an agency")
    w.step("add", 600)
    w.tap("A card from an agency")
    w.see("New for you")
    w.step("agencies asked", 500)
    w.tap("Add the pass")
    w.see("Checked with the Park Service today")
    w.step("parks pass added", 1600)
    w.tap_label("Back")
    w.step("wallet, with the pass", 2200)
    w.expect("the pass is tucked in last", w.order(), start + ["parks"])
    w.tap("Add a credential or relationship")
    w.tap("A card from an agency")
    w.see("Nothing new today")
    w.step("agencies asked again", 400)
    w.tap("Done")
    w.tap("Add a credential or relationship")
    w.tap("Someone to act for you")
    w.see("For how long")
    w.tap("Morgan Lee")
    w.tap("Alex Rivera")
    w.tap("90 days")
    w.step("delegate form")
    w.tap("Ask Alex to accept")
    w.see("What happens next")
    w.step("delegate sent", 1600)
    w.tap("Done")
    w.section("Forms")
    w.see("1 acting for you")
    w.step("forms, one delegate", 500)
    w.home()
    w.tap("Add a credential or relationship")
    w.tap("Someone you act for")
    w.see("Who acts for you")
    w.see("Sam, Mia and Leo")
    w.step("delegates", 500)
    w.tap("End")
    w.see("Access ended for Alex")
    w.step("access ended", 300)
    w.tap("Undo")
    w.see("Alex Rivera")
    w.step("undone", 500)
    w.tap_label("Back")


def sharing(w: Wallet):
    w.section("Show")
    w.see("Face to face")
    w.step("show tab", 500)
    w.section("Benefits")
    w.see("Find benefits")
    w.step("benefits tab", 500)
    w.section("Forms")
    w.step("forms tab", 500)
    w.tap("Tax preparer app")
    w.see("Wants records to prepare")
    w.step("tax request", 600)
    w.tap_label("Share Wage statements, 2026")
    w.see("Approve 4 items")
    w.tap_label("Share Wage statements, 2026")
    w.see("Approve 3 items")
    w.step("an optional record, on and off", 300)
    w.tap("Approve 3 items", wait=3400)
    w.tap("Service dates from Defense")
    w.tap("Decline")
    w.expect("service request declined", w.held("Veterans Affairs. Service dates"), False)
    w.step("tax request approved", 600)
    w.tap("Activity")
    w.see("AGI, IP PIN, dependents")
    w.step("activity in America", 500)
    w.tap_label("End sharing with Tax preparer app")
    w.see("Ended: Tax preparer app")
    w.step("one share ended", 300)
    w.tap("Undo")
    w.step("undone", 600)
    w.tap("End all")
    w.see("Nothing is shared right now")
    w.step("all ended", 300)
    w.tap("Undo")
    w.see("Tax preparer app")
    w.step("undone", 600)
    w.open("Your phone’s wallet")
    w.see("Also in Apple Wallet")
    w.step("cards and their copies", 500)
    w.tap("Veteran")
    w.see("VA issues a separate copy")
    w.tap("Google Wallet", wait=1500)
    w.see("VA issued it today")
    w.step("a copy in Google Wallet", 500)
    w.tap("Done")
    w.see("Also in Google Wallet")
    w.tap_label("Back")
    w.tap("Activity")
    w.see("Shown in person")
    w.see("Issued by Utah DLD")
    w.step("activity tab", 500)
    w.tap_label("End sharing with Apple Wallet")
    w.see("Removed from Apple Wallet")
    w.step("copy taken back", 300)
    w.tap("Undo")
    w.see("Issued by Utah DLD")
    w.step("undone", 600)
    w.expect("each app lists only what happened in it", w.held("End sharing with Tax preparer app"), False)
    w.home()


def second_wallet(w: Wallet, ids, start):
    reset_refund(w, "$1,284")
    w.expect("Jordan’s starting order in America", w.order(), start)
    w.app("login")
    w.expect("Jordan’s starting order in Login", w.order(), ids)
    w.tap_label("Account and settings")
    w.see("Viewing as")
    w.tap("Casey Morgan")
    w.step("account, Casey chosen", 400)
    w.tap("Start unverified")
    prove_casey(w)
    irs(w)
    w.app("login")
    w.step("Casey's wallet", 2200)
    w.expect("Casey's IDs", w.order(), ["passport", "license", "cac"])
    w.app("america")
    refund(w, "Casey Morgan", "$640", "Chase", "Savings", "•••• 0284")
    w.card("cac")
    w.see("At a checkpoint they will see")
    w.step("CAC", 900)
    w.tap("Show at a checkpoint")
    w.see("Tap to renew.")
    w.step("CAC code", 500)
    w.tap("Done")
    w.tap("Share your traveler number")
    w.see("Known Traveler Number")
    w.step("airline request", 600)
    w.tap("Approve and share", wait=3200)
    w.see("Traveler number shared")
    w.step("airline approved", 600)
    w.tap_label("Back")
    w.card("passport")
    w.see("They will see")
    w.step("Casey's passport", 900)
    w.tap("Airline check-in")
    w.see("Wants your passport details")
    w.step("check-in request", 600)
    w.tap("Approve and share", wait=4000)
    w.in_view("Checked in", one_line=True)
    w.in_view("You answered today", one_line=True)
    w.in_view("Coming home")
    w.step("check-in approved", 600)
    w.tap_label("Back")
    w.app("america")
    w.tap("Add a credential or relationship")
    w.tap("A child")
    w.tap("Agree and check records")
    w.see("Add Avery to Family")
    w.tap("Add Avery to Family")
    w.see("Avery is in your wallet")
    w.step("Casey adds a child", 1600)
    w.tap("Done")
    w.step("Casey's wallet, with a Family card", 2200)
    w.expect("Casey now holds a Family card", w.order(), ["refund", "family"])
    reset_refund(w, "$640")
    w.expect("Casey's cards after starting over", w.order(), ["refund"])


def navigation_cases(w: Wallet):
    page = w.page
    w.start()
    w.card("license")
    w.expect("the age choice hides the printed address", page.get_by_role("region", name="Driver’s license").get_by_text("419 Flintleaf Ln, Provo, UT 84604").count(), 0)
    w.tap("Compare addresses")
    w.tap("Change your current address")
    w.tap("127 Sagehill Ct, Sandy, UT 84092")
    w.tap_label("Close")
    w.expect("an unsent letter changes nothing", w.held("Confirm with the letter"), False)
    w.tap("Change your current address")
    w.tap("127 Sagehill Ct, Sandy, UT 84092")
    w.tap("Send the letter")
    w.see("68 Elkstone Dr, Ogden, UT 84403")
    w.see("Letter sent today")
    w.tap_label("Back")
    w.expect("person returns to license", w.at("/license"), True)
    w.tap("Whole card")
    w.tap("419 Flintleaf Ln, Provo, UT 84604")
    w.see("127 Sagehill Ct, Sandy, UT 84092")
    w.tap("Confirm with the letter")
    w.see("127 Sagehill Ct, Sandy, UT 84092")
    w.expect("the old current address is gone", page.get_by_text("68 Elkstone Dr, Ogden, UT 84403").count(), 0)
    w.tap_label("Back")
    w.tap("Whole card")
    w.tap("Show a code")
    w.tap("See what they see")
    w.see("419 Flintleaf Ln, Provo, UT 84604")
    w.expect("the printed address stays on the ID", page.get_by_text("127 Sagehill Ct, Sandy, UT 84092").count(), 0)
    w.tap("Done")
    w.tap_label("Back")
    w.step("a moved person keeps the printed address")

    w.person()
    w.tap_label("Add to your phone’s wallet")
    for wallet in ("Samsung Wallet", "Apple Wallet"):
        w.tap(wallet)
        w.see("GSA issued it today")
        w.see("Done")
    w.tap("Done")
    w.tap_label("Back")
    w.open("Your phone’s wallet")
    w.see("Also in Apple and Samsung Wallet")
    w.tap_label("Verified person. Also in Apple and Samsung Wallet")
    w.tap("Google Wallet")
    w.see("Done")
    w.tap("Done")
    w.see("Also in Apple, Google and Samsung Wallet")
    w.tap_label("Back")
    w.home()
    w.person()
    w.tap_label("View your phone wallet copies")
    w.expect("all three copies present", page.get_by_text("Added", exact=True).count(), 3)
    w.expect("no fourth copy offered", page.get_by_role("button", name="Add this card").count(), 0)
    w.tap("Done")
    w.tap_label("Back")
    w.open("Your phone’s wallet")
    w.expect("refund is absent from the copy list", w.held("Tax refund. Only"), False)
    for name in ("U.S. Passport", "Driver’s license", "Veteran", "Federal employee"):
        w.tap_label(f"{name}. Only in this wallet")
        w.see("Add to phone wallet")
        w.tap("Done")
        w.expect(f"{name} returns to copy list", w.at("/phone-wallet"), True)
        w.expect("the copy list has no selection in the address", "?" in page.url, False)
    w.tap_label("Back")
    w.tap("Activity")
    w.tap("End all")
    w.see("Nothing is shared right now")
    w.home()
    w.person()
    w.expect("taking back all copies clears the issuer button", w.held("Add to your phone’s wallet"), True)
    w.tap_label("Back")
    w.card("veteran")
    w.tap("Let someone act for you at VA")
    w.tap("Let someone act for you")
    w.tap_label("Appointments and messages")
    w.tap_label("Prescription refills")
    w.see("Choose at least one")
    w.tap_label("Close")
    w.expect("cancel delegate returns to list", w.at("/delegates"), True)
    w.go_back("login")
    w.expect("the way back returns to Veteran", w.at("/veteran"), True)
    w.tap_label("Back")
    w.step("phone wallets and the VA shortcut")

    # Sound is each app’s own setting. The refund is in America.
    w.app("america")
    w.tap_label("Account and settings")
    w.tap_label("Sound effects")
    page.evaluate("window.__sfx.splice(0)")
    w.tap_label("Haptics")
    w.tap("Replay the opening", wait=1900)
    w.card("refund")
    w.tap("Wells Fargo")
    w.tap("Approve $1,284 to •••• 0726", wait=40)
    w.tap_label("Back")
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    page.wait_for_timeout(2000)
    w.expect("muting survives a person switch", page.evaluate("window.__sfx.splice(0)"), [])
    w.expect("Casey has an unclaimed refund", w.held("Tax refund, IRS · $640 · Claim"), True)
    w.tap("Activity")
    w.expect("no late payment to a different person", page.get_by_text("IRS tax refund", exact=True).count(), 0)
    w.home()
    w.tap_label("Account and settings")
    w.tap_label("Haptics")
    w.tap_label("Sound effects")
    w.tap_label("Close")
    w.expect("sound resumes", "toggleOn" in page.evaluate("window.__sfx"), True)
    w.open("Let someone act for you")
    w.see("People who name you will appear here.")
    w.tap("Let someone act for you")
    w.tap("Pat Morgan")
    w.tap("Ask Pat to accept")
    w.see("Pat accepted")
    w.tap("Done")
    w.see("TRICARE · until")
    w.tap_label("Back")
    w.tap("Activity")
    w.tap_label("End access for Pat Morgan")
    w.see("Access ended for Pat")
    w.home()
    w.tap("Add a credential or relationship")
    w.tap("Someone you act for")
    w.expect("Pat's grant ended in both places", w.held("End access for Pat Morgan"), False)
    w.tap_label("Back")
    w.step("quiet opening, person switch and TRICARE")


def short_cases(w: Wallet):
    w.start(664)
    w.check_strips(44)
    w.card("license")
    w.page.wait_for_timeout(600)
    w.in_view("Car rental app")
    w.in_view("They see your age check", one_line=True)
    w.tap_label("Back")
    w.card("passport")
    w.tap("Whole page")
    w.tap("Show a code")
    w.tap("See what they see", wait=600)
    w.in_view("14 MAR 2033")
    w.tap("In a browser", wait=450)
    w.in_view("login.gov")
    w.in_view("14 MAR 2033")
    w.tap("Done")
    w.tap_label("Back")
    w.open("Tax preparer app", wait=550)
    w.in_view("Apr 15, 2027")
    w.in_view("You can end access early", one_line=True)
    w.tap_label("Share Dependents")
    w.in_view("The preparer needs", one_line=True)
    w.tap_label("Close")
    w.home()
    w.tap("Add a credential or relationship")
    w.tap("Someone to act for you", wait=600)
    w.in_view("No end")
    w.in_view("VA sees Alex", one_line=True)
    w.tap_label("Close")
    w.tap("Add a credential or relationship")
    w.tap("A card from an agency")
    w.see("Add the pass")
    w.page.wait_for_timeout(700)
    w.in_view("Military Lifetime Pass")
    w.tap("Add the pass", wait=700)
    w.in_view("Covers park entrance fees")
    w.in_view("The gate sees a valid pass", one_line=True)
    w.tap_label("Back", wait=1900)
    w.expect("the pass joins America’s pocket", w.order(), ["family", "refund", "parks"])
    w.check_strips(44)
    w.step("terms and a new card at 664")
    w.page.set_viewport_size({"width": 390, "height": 844})
    w.page.wait_for_timeout(500)
    w.check_strips(44)
    w.app("login")
    w.check_strips(44)
    w.in_view("Verified person")
    w.page.set_viewport_size({"width": 390, "height": 664})
    w.page.wait_for_timeout(500)
    w.check_strips(44)
    w.in_view("Verified person")
    w.app("america")
    w.tap_label("Account and settings", wait=600)
    w.visible(w.page.get_by_text("Changes last until you close this page.")).scroll_into_view_if_needed()
    w.in_view("Changes last until you close this page.", one_line=True)
    w.tap("Arrange cards", wait=600)
    w.in_view("Changes show up in your pocket right away.", one_line=True)
    w.tap_label("Move National parks pass up")
    w.in_view("National parks pass is now 2 of 3.", one_line=True)
    w.tap("Done")
    w.tap_label("Close", wait=700)
    w.expect("move the new card", w.order(), ["family", "parks", "refund"])


def arrange_cases(w: Wallet):
    page = w.page
    w.start(664, app="login")
    initial = ["passport", "license", "veteran", "employee"]
    w.tap_label("Account and settings", wait=600)
    w.visible(page.get_by_text("Arrange cards")).scroll_into_view_if_needed()
    w.in_view("Arrange cards")
    w.tap("Arrange cards")
    w.see("Use the arrows")
    w.expect("first card cannot go higher", page.get_by_role("button", name="Move U.S. Passport up", disabled=True).count(), 1)
    w.expect("last card cannot go lower", page.get_by_role("button", name="Move Federal employee down", disabled=True).count(), 1)

    def move(label):
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        w.expect("focus follows the card", page.evaluate("document.activeElement.ariaLabel"), label)

    up = "Move Federal employee up"
    page.get_by_role("button", name=up).focus()
    for _ in range(len(initial) - 1):
        move(up)
    w.see("Federal employee is now 1 of 4")
    w.expect("top reached", page.get_by_role("button", name=up, disabled=True).count(), 1)
    page.keyboard.press("Tab")
    move("Move Federal employee down")
    w.see("Federal employee is now 2 of 4")
    w.tap("Done")
    w.expect("arranging ends in Account", w.at("/account"), True)
    w.tap_label("Close", wait=650)
    w.expect("order in the pocket", w.order(), ["passport", "employee", "license", "veteran"])
    w.tap_label("Account and settings")
    w.tap_label("Close")
    for _ in range(3):
        page.keyboard.press("Tab")
    w.expect("Tab follows the new order", page.evaluate("document.activeElement.ariaLabel").startswith(CARDS["employee"]), True)
    page.keyboard.press("Enter")
    w.see("Checked with your agency")
    w.tap_label("Back")
    w.step("moved without dragging")
    reset_refund(w, "$1,284")
    w.app("login")
    w.expect("reset restores Jordan’s order", w.order(), initial)

    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap("Arrange cards")
    w.expect("only Casey’s cards can move", page.get_by_role("button", name="Move ").count(), 6)
    w.tap_label("Move Common Access Card up")
    w.see("Common Access Card is now 2 of 3")
    w.tap_label("Back")
    w.tap_label("Close", wait=1650)
    w.expect("Casey’s changed order", w.order(), ["passport", "cac", "license"])
    reset_refund(w, "$640")
    w.app("login")
    w.expect("reset restores Casey’s order", w.order(), ["passport", "license", "cac"])
    w.step("Casey’s order restored")


def touch_cases(w: Wallet):
    page = w.page
    w.start(664)
    session = page.context.new_cdp_session(page)
    session.send("Emulation.setTouchEmulationEnabled", {"enabled": True})

    def swipe(y, distance, cancel=False):
        def send(kind, offset=None):
            points = [] if offset is None else [{"x": 195, "y": round(y + offset)}]
            session.send("Input.dispatchTouchEvent", {"type": "touch" + kind, "touchPoints": points})

        send("Start", 0)
        page.wait_for_timeout(110)
        for step in range(1, 11):
            send("Move", distance * step / 10)
            page.wait_for_timeout(24)
        page.wait_for_timeout(140)
        send("Cancel" if cancel else "End")
        page.wait_for_timeout(800)

    try:
        w.app("login")
        initial = w.order()
        swipe(w.box(CARDS["license"])["y"] + 16, 59, cancel=True)
        w.expect("canceled drag keeps the order", w.order(), initial)
        swipe(w.box(CARDS["license"])["y"] + 16, 59)
        reordered = ["passport", "veteran", "license", "employee"]
        w.expect("finger moves the license", w.order(), reordered)
        start = w.box(CARDS["employee"])["y"] + 16
        pocket = w.box(CARDS[initial[0]])["y"]
        swipe(start, pocket - 112 - start)
        w.expect("carried to the federal ID", w.at("/employee"), True)
        w.see("Checked with your agency")
        w.tap_label("Back", wait=800)
        w.expect("a carried card returns to its own slot", w.order(), reordered)
        w.card("license")
        w.tap("Whole card", wait=650)
        w.in_view("419 Flintleaf Ln, Provo, UT 84604")
        page.set_viewport_size({"width": 390, "height": 568})
        page.wait_for_timeout(250)
        before = w.box("Car rental app")["y"]
        swipe(175, -108)
        w.expect("vertical touch on a card scrolls its screen", w.box("Car rental app")["y"] < before - 50, True)
        w.in_view("Car rental app")
        page.set_viewport_size({"width": 390, "height": 664})
        w.step("touch drag, cancel, carry and scroll")
    finally:
        session.send("Emulation.setTouchEmulationEnabled", {"enabled": False})
        session.detach()


def recovery(w: Wallet):
    """An address one of the apps doesn’t know, opened on its own the way a stale bookmark would be."""
    path = w.url + "america/missing-screen?start=home"
    w.page.route(path, lambda route: route.fulfill(path=WALLET / "index.html", content_type="text/html"), times=1)
    w.page.goto(path)
    w.see("Not here")
    w.step("unknown screen")
    w.tap("Back to the start")
    w.landed()
    w.expect("recovered at the wallet", w.at(""), True)
    w.expect("fresh claim after recovery", w.held("Tax refund, IRS · $1,284 · Claim"), True)


def reduced_motion(w: Wallet):
    page = w.page
    page.emulate_media(reduced_motion="reduce")
    try:
        page.goto(w.url + "?start=home")
        w.landed()
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(140)
        label = CARDS["refund"]
        initial = w.box(label)
        page.wait_for_timeout(650)
        w.expect("no rise through the pocket", w.box(label), initial)
        page.mouse.move(140, initial["y"] + 16)
        page.mouse.down()
        page.wait_for_timeout(180)
        w.expect("press without a jump", w.box(label), initial)
        page.mouse.move(204, initial["y"] - 78, steps=8)
        page.wait_for_timeout(150)
        held = w.box(label)
        for dim in ("width", "height"):
            w.expect("held without tilt or zoom", round(held[dim]), round(initial[dim]))
        page.mouse.up()
        page.wait_for_timeout(800)
        page.evaluate("""() => {
            const firstPaint = () => {
                const bank = document.querySelector('[role="radio"][aria-label^="Chase"]');
                if (bank?.offsetHeight) {
                    window.__bankVisible = bank.checkVisibility({opacityProperty: true});
                } else {
                    requestAnimationFrame(firstPaint);
                }
            };
            requestAnimationFrame(firstPaint);
        }""")
        w.card("refund")
        page.wait_for_function("typeof window.__bankVisible === 'boolean'")
        w.expect("bank choice visible on first reduced-motion frame", page.evaluate("window.__bankVisible"), True)
        w.tap("Chase")
        page.get_by_role("button", name="Approve").click()
        w.see("Sending your refund")
        w.expect("no spinning indicators", page.evaluate("document.getAnimations().length"), 0)
        w.see("Deposited")
        w.tap("Done")
        w.expect("receipt in a still wallet", w.held("Tax refund, IRS · $1,284 · Deposited"), True)
        w.step("motion reduced, answers still arrive")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def keyboard_cases(w: Wallet):
    page = w.page
    w.start(664)

    def press(key, wait=150):
        page.keyboard.press(key)
        page.wait_for_timeout(wait)

    def focus(label):
        w.expect("keyboard focus", page.evaluate("document.activeElement.getAttribute('aria-label')"), label)

    def selected(name):
        w.expect(f"{name} is the only active tab", page.get_by_role("tab", selected=True).count(), 1)
        w.expect(f"{name} is selected", page.get_by_role("tab", name=name, selected=True).count(), 1)
        w.expect("one exposed tab panel", page.get_by_role("tabpanel").count(), 1)

    selected("Home")
    press("Tab")
    focus("Home")
    press("ArrowRight")
    focus("Benefits")
    selected("Benefits")
    press("ArrowRight")
    focus("Forms")
    selected("Forms")
    w.expect("no wallet behind Forms", page.get_by_role("button", name="Account and settings").count(), 0)
    forms = ("Apply for VA health care. Two questions left to answer.", "Replace a Social Security card. One question left to answer.")
    for form in forms:
        press("Tab")
        focus(form)
    press("Tab")
    focus(IRS_REQUEST)
    press("Tab")
    press("Tab")
    press("Tab")
    request = "Tax preparer app. Asks for records to file your return."
    focus(request)
    press("Enter")
    w.see("Wants records to prepare")
    w.expect("default records", page.get_by_role("switch", checked=True).count(), 3)
    press("Tab")
    focus("Close")
    press("Tab")
    focus("Share Adjusted gross income, 2025")
    press("Space")
    w.expect("turning a record off", page.get_by_role("switch", checked=True).count(), 2)
    w.expect("required record blocks approval", page.get_by_role("button", name="Approve 2 items", disabled=True).count(), 1)
    press("Enter")
    w.expect("approval restored", page.get_by_role("button", name="Approve 3 items", disabled=False).count(), 1)
    press("Shift+Tab")
    press("Enter")
    focus(request)
    press("Shift+Tab")
    press("Shift+Tab")
    press("Shift+Tab")
    focus(IRS_REQUEST)
    for form in reversed(forms):
        press("Shift+Tab")
        focus(form)
    press("Shift+Tab")
    focus("Forms")
    press("End")
    selected("Activity")
    press("Home")
    selected("Home")
    w.step("keyboard tabs, switches and Close")

    initial = w.box(CARDS["refund"])["y"]
    press("Tab")
    focus("Account and settings, JR")
    press("Enter")
    w.expect("current sample person", page.get_by_role("radio", name="Jordan Rivera", checked=True).count(), 1)
    press("Tab")
    focus("Close")
    press("Enter")
    focus("Account and settings, JR")
    # The alert is the first thing in the page, and says what differs and what its button does.
    alert = "Addresses differ. USPS has Ogden. IRS and VA have Provo. Fix"
    press("Tab")
    focus(alert)
    press("Enter")
    w.see("Mailing addresses")
    press("Tab")
    focus("Back")
    press("Enter")
    focus(alert)
    press("Tab")
    focus("All messages, 2 new")
    # On a short screen the alert takes the room of the second message.
    for start in ("Utah DWS.", "Jordan Rivera.", "Forms and requests."):
        press("Tab")
        w.expect(f"focus on {start}", page.evaluate("document.activeElement.ariaLabel").startswith(start), True)
    for name in ["family", "refund"]:
        press("Tab")
        w.expect(f"focus on {name}", page.evaluate("document.activeElement.ariaLabel").startswith(CARDS[name]), True)
    w.expect("Tab keeps the cards in the pocket", w.box(CARDS["refund"])["y"], initial)
    press("Enter", 450)
    w.see("Verified payee")
    w.expect("unselected deposit disabled", page.get_by_role("button", name="Approve deposit", disabled=True).count(), 1)
    press("Tab")
    focus("Back")
    press("Tab")
    press("ArrowDown")
    w.expect("savings radio selected", page.get_by_role("radio", name="Wells Fargo", checked=True).count(), 1)
    press("Tab")
    focus("Approve $1,284 to •••• 0726")
    press("Enter", 100)
    w.expect("busy refund", page.get_by_role("button", name="Sending your refund").get_attribute("aria-busy"), "true")
    focus("Sending your refund")
    press("Enter")
    w.see("Deposited")
    focus("Done")
    press("Enter")
    focus("Tax refund, IRS · $1,284 · Deposited")
    w.step("keyboard focus after the deposit")

    w.card("license")
    w.expect("initial proof", page.get_by_role("radio", name="Age", checked=True).count(), 1)
    for _ in range(3):
        press("Tab")
    focus("Age")
    press("ArrowRight")
    w.expect("driving proof", page.get_by_role("radio", name="Driving", checked=True).count(), 1)
    w.tap("Show a code")
    w.tap("See what they see")
    w.tap("Done")
    focus("Show a code")
    w.step("focus after a check")

    w.start(664)

    def tab_to(label):
        for _ in range(5):
            press("Tab", 80)
            if (page.evaluate("document.activeElement.ariaLabel") or "").startswith(label):
                return
        focus(label)

    tab_to("Home")
    for _ in range(3):
        press("ArrowRight")
    selected("Records")
    tab_to("Social Security")
    press("Enter")
    tab_to("Pull a copy")
    press("Enter")
    w.see("Pulled into wallet")
    w.in_view("No Social Security numbers or proof of custody.")
    tab_to("PDF")
    press("ArrowRight")
    focus("CSV")
    press("ArrowLeft")
    focus("PDF")
    page.set_viewport_size({"width": 390, "height": 560})
    page.wait_for_timeout(300)
    press("Shift+Tab")
    w.expect("scrolling document can take focus", page.evaluate("document.activeElement.tabIndex === 0 && document.activeElement.scrollHeight > document.activeElement.clientHeight"), True)
    press("PageDown", 350)
    w.expect("keyboard scrolls the document", page.evaluate("document.activeElement.scrollTop > 0"), True)
    press("Tab")
    focus("PDF")
    press("Tab")
    focus("Download")
    page.set_viewport_size({"width": 390, "height": 664})
    for _ in range(3):
        press("Shift+Tab")
    focus("Back")
    press("Enter")
    for _ in range(2):
        press("Shift+Tab")
    focus("Records")
    press("ArrowLeft")
    selected("Forms")
    for _ in range(3):
        press("Tab")
    focus(IRS_REQUEST)
    press("Enter")
    tab_to("2025")
    press("ArrowRight")
    focus("2024")
    w.see("$69,560")
    press("ArrowLeft")
    focus("2025")
    tab_to("Share Family link")
    press("Space")
    w.expect("family selected with Space", page.get_by_role("switch", checked=True).count(), 3)
    tab_to("Once")
    press("ArrowRight")
    focus("Ongoing")
    tab_to("Approve updates")
    press("Enter")
    w.see("Your receipt is in Activity.")
    tab_to("Done")
    press("Enter")
    w.expect("focus returns to the request list", page.evaluate("document.activeElement.id"), "panel-Forms")
    w.step("read, choose a file and approve by keyboard")


RECORDS = {
    "Income and work": [
        ("Social Security", "$74,820", "$46,250"),
        ("Internal Revenue Service", "$72,410", "$45,050"),
        ("Department of Labor", "Claim accepted", None),
        ("OPM and agency HR", "Since Feb 2023", None),
        ("Railroad Retirement Board", "$25,650", None),
        ("State unemployment office", "$8,290", None),
    ],
    "Money and education": [
        ("Department of Education", "$8,430", "$3,125"),
        ("Treasury’s Fiscal Service", "Series I", "Series EE"),
        ("Small Business Administration", "$2,460", None),
    ],
    "Identity and addresses": [
        ("U.S. Postal Service", "68 Elkstone Dr, Ogden, UT 84403", "56 Pinewind Ct, Fayetteville, NC 28303"),
        ("State birth records office", "Apr 25, 1988", None),
        ("Census Bureau", "31", "23"),
        ("Marriage records office", "Ohio", "Texas"),
        ("State DMV", "04/21/1988", "09/13/1996"),
    ],
    "Travel and citizenship": [
        ("State Department", "Mar 2033", "Mar 2033"),
        ("Customs and Border Protection", "Global Entry member", "No membership"),
        ("Transportation Security Administration", "Expired", None),
        ("Citizenship and Immigration Services", "Form I-130", "May 4, 2018"),
    ],
    "Military service": [
        ("Department of Defense", "Navy", "Sergeant"),
        ("National Archives", "DD 214", None),
        ("Selective Service System", "Registered", "Registered"),
        ("Veterans Affairs", "40% combined", None),
    ],
    "Health and support": [
        ("Medicare · CMS", "Jul 1, 2022", None),
        ("FEMA", "Home repair", None),
        ("HealthCare.gov", "Form 1095-A", None),
        ("HUD and local housing", "Housing Choice Voucher", None),
        ("State Medicaid office", "Dec 2020", None),
        ("State SNAP office", "Nov 2020", None),
    ],
}


IRS_REQUEST = "Internal Revenue Service. Name and earnings from Social Security"
IRS_ADDRESS = "Internal Revenue Service. Mailing address from USPS"
VA_ADDRESS = "Veterans Affairs. Mailing address from USPS"
CONCEPT = "Concept, sample data"
TABLES = {
    "Social Security", "Internal Revenue Service", "Railroad Retirement Board", "State unemployment office",
    "Department of Education", "Treasury’s Fiscal Service", "Small Business Administration", "Medicare · CMS",
    "HealthCare.gov", "State Medicaid office",
}


def pdf_text(data):
    assert data.startswith(b"%PDF-") and data.rstrip().endswith(b"%%EOF")
    streams = re.findall(rb"\nstream\r?\n(.*?)\r?\nendstream", data, re.S)
    return "\n".join(
        bytes.fromhex(chunk.decode()).decode("cp1252")
        for stream in streams
        for chunk in re.findall(rb"<([0-9A-Fa-f]+)> Tj", zlib.decompress(stream))
    )


def download(w: Wallet, suffix="pdf"):
    page = w.page
    copy = page.get_by_role("region", name="Your copy", exact=True)
    copy.get_by_role("button", name="Download", exact=True).wait_for()
    w.expect("one file action", copy.get_by_role("button", name=re.compile("^(Share|Download)$")).count(), 1)
    w.expect("download with no file sharing", copy.get_by_role("button", name="Share", exact=True).count(), 0)
    with page.expect_download() as event:
        copy.get_by_role("button", name="Download", exact=True).click()
    item = event.value
    w.expect("sample filename and extension", item.suggested_filename.endswith("-sample." + suffix), True)
    w.expect("no name in filename", any(n in item.suggested_filename for n in ("jordan", "casey", "rivera", "morgan")), False)
    data = item.path().read_bytes()
    item.delete()
    w.see(f"{suffix.upper()} download started.")
    return data


def check_copy(w: Wallet, agency, value):
    page = w.page
    copy = page.get_by_role("region", name="Your copy", exact=True)
    w.expect("a document never grants access", copy.get_by_role("switch").count(), 0)
    w.expect("only navigation and a file action", copy.get_by_role("button").count(), 3)
    text = pdf_text(download(w))
    for expected in [agency, value.removesuffix(" combined"), CONCEPT, "Dec 13, 2026", "UPDATED AT SOURCE", "PULLED INTO WALLET"]:
        w.expect(f"{expected} in {agency} PDF", expected in text, True)
    option = copy.get_by_role("radio", name=re.compile("CSV$"))
    w.expect("tabular copies offer CSV", option.count(), int(agency in TABLES))
    if agency in TABLES:
        option.click()
        rows = list(csv.DictReader(io.StringIO(download(w, "csv").decode("utf-8-sig"))))
        w.expect("periods", len(rows), {"Social Security": 3, "State unemployment office": 4}.get(agency, 1))
        for row in rows:
            w.expect("source in CSV", row["Source agency"], agency)
            w.expect("mark in CSV", row["Notice"], CONCEPT)
            w.expect("pull date in CSV", row["Pulled into wallet"], "Dec 13, 2026")
            w.expect("same agency date", row["Updated at source"] in text, True)
            w.expect("no broken CSV columns", None in row or None in row.values(), False)
        if agency == "Internal Revenue Service":
            w.expect("income CSV excludes mailing details", list(rows[0])[5:], ["Name", "Tax year", "W-2 wages (USD)", "Adjusted gross income (USD)"])
        if value.startswith("$"):
            w.expect("numeric amount in CSV", any(value.replace("$", "").replace(",", "") in row.values() for row in rows), True)


def downloads(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(844)
        page.evaluate("""() => {
            navigator.share = () => {throw Error('File sharing is unsupported')};
            navigator.canShare = ({files}) => !files;
        }""")
        record_tab(w, "Records")
        w.tap("Social Security")
        w.tap("Pull a copy", wait=55)
        page.clock.fast_forward(1500)
        w.see("Download")
        text = pdf_text(download(w))
        for field in [CONCEPT, "Social Security", "Jordan Rivera", "Dec 2, 2026", "Dec 13, 2026",
                      "2025", "$74,820", "2024", "$69,560", "2023", "$61,300", "Sam Rivera and Mia Rivera"]:
            w.expect(f"{field} on the PDF", field in text, True)
        w.tap_label("Earnings CSV")
        rows = list(csv.DictReader(io.StringIO(download(w, "csv").decode("utf-8-sig"))))
        expected = [("2025", "74820"), ("2024", "69560"), ("2023", "61300")]
        w.expect("one row per year", [(r["Year"], r["Earnings (USD)"]) for r in rows], expected)
        for row in rows:
            w.expect("name and provenance", [row[k] for k in ("Name", "Source agency", "Updated at source", "Pulled into wallet", "Notice")],
                     ["Jordan Rivera", "Social Security", "Dec 2, 2026", "Dec 13, 2026", CONCEPT])
            w.expect("no family details in the earnings table", any("Mia" in v or "Sam " in v for v in row.values()), False)
        w.tap_label("Back")
        record_tab(w, "Activity")
        w.expect("two file exports", page.get_by_text("Exported", exact=True).count(), 2)
        w.expect("no recipients guessed", page.get_by_text("Your wallet can’t see where the file went.").count(), 2)
        w.expect("no receipts or access for exports", page.get_by_role("button", name="See details").count(), 0)
        w.expect("no new grants", page.get_by_role("button", name="End sharing").count(), 1)
        w.step("download a PDF and earnings CSV")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def web_share(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(844)
        page.evaluate("""() => {
            window.shared = [];
            window.mode = 'cancel';
            navigator.canShare = ({files}) => files?.length === 1 && files[0] instanceof File && files[0].size > 0;
            navigator.share = async (data) => {
                if (!navigator.userActivation.isActive) throw Error('Missing user gesture');
                if (Object.keys(data).join() !== 'files' || !navigator.canShare(data)) throw Error('Expected one file');
                if (window.mode === 'cancel') throw new DOMException('Cancelled', 'AbortError');
                if (window.mode === 'failed') throw new DOMException('Not supported', 'NotAllowedError');
                const [file] = data.files;
                window.shared.push({name:file.name, type:file.type, bytes:Array.from(new Uint8Array(await file.arrayBuffer()))});
            };
        }""")
        record_tab(w, "Records")
        open_file(w, "Social Security")

        def share():
            copy = page.get_by_role("region", name="Your copy", exact=True)
            w.expect("no separate download", copy.get_by_role("button", name="Download").count(), 0)
            copy.get_by_role("button", name="Share", exact=True).click()
            page.wait_for_timeout(120)

        w.see("Save the file or choose an app")
        share()
        w.expect("cancelled share kept the action", w.held("Download"), False)
        leave_file(w)
        record_tab(w, "Activity")
        w.expect("cancelling exports nothing", page.get_by_text("Exported", exact=True).count(), 0)
        record_tab(w, "Records")
        w.tap("Social Security")
        page.evaluate("window.mode = 'share'")
        share()
        w.see("PDF exported to the share sheet")
        w.tap_label("Earnings CSV")
        share()
        w.see("CSV exported to the share sheet")
        pdf, table = page.evaluate("window.shared")
        w.expect("PDF attachment", (pdf["type"], pdf["name"].endswith(".pdf")), ("application/pdf", True))
        w.expect("CSV attachment", (table["type"], table["name"].endswith(".csv")), ("text/csv", True))
        document = pdf_text(bytes(pdf["bytes"]))
        for expected in [CONCEPT, "Dec 2, 2026", "Jordan Rivera", "Sam Rivera and Mia Rivera", "$69,560"]:
            w.expect(f"shared PDF includes {expected}", expected in document, True)
        w.expect("year in shared CSV", "2024,69560" in bytes(table["bytes"]).decode(), True)
        page.evaluate("window.mode = 'failed'")
        share()
        w.see("Sharing failed")
        w.expect("retry downloads the same file", download(w, "csv"), bytes(table["bytes"]))
        w.tap_label("Back")
        record_tab(w, "Activity")
        w.expect("a failed share is not logged", page.get_by_text("Exported", exact=True).count(), 3)
        w.expect("no receipt after a share sheet", page.get_by_role("button", name="See details").count(), 0)
        record_tab(w, "Forms")
        w.expect("exports leave the IRS request open", w.held(IRS_REQUEST), True)
        w.step("share files, cancel and retry")
        record_tab(w, "Records")
        page.evaluate("() => { navigator.canShare = ({files}) => files[0].type === 'application/pdf' }")
        w.tap("Social Security")
        w.see("Save the file or choose an app")
        w.tap_label("Earnings CSV")
        w.expect("CSV falls back independently", download(w, "csv"), bytes(table["bytes"]))
        w.tap_label("Full PDF")
        w.see("Save the file or choose an app")
        page.evaluate("window.mode = 'share'")
        share()
        w.see("PDF exported to the share sheet")
        w.expect("one call per supported share", page.evaluate("window.shared.map(f => f.type)"), ["application/pdf", "text/csv", "application/pdf"])
        page.evaluate("() => { navigator.canShare = () => {throw new TypeError('Unsupported')} }")
        w.tap_label("Earnings CSV")
        w.expect("capability error still permits saving", download(w, "csv"), bytes(table["bytes"]))
        w.step("file support differs by format")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def choose_casey(w: Wallet):
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close", wait=1800)


def record_tab(w: Wallet, name):
    w.section(name)


def pulls(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person, total in (("Jordan", 28), ("Casey", 13)):
            if person == "Casey":
                record_tab(w, "Home")
                choose_casey(w)
            record_tab(w, "Records")
            w.see(f"Agencies · {total}")
            w.expect("topic and count lead the accessible name", w.held("Income and work. 0 of "), True)
            w.tap_label("Documents · 0")
            w.tap("No copies yet")
            w.tap("Social Security")
            w.tap("Pull a copy", wait=45)
            w.tap_label("Close")
            page.clock.fast_forward(1600)
            w.see("Documents · 0")
            count = 0
            for group, items in RECORDS.items():
                available = [(agency, j if person == "Jordan" else c) for agency, j, c in items]
                available = [(agency, value) for agency, value in available if value]
                if not available:
                    w.expect(f"{group} absent for {person}", w.held(group), False)
                    continue
                w.tap(group, wait=35)
                w.expect(f"{person} agencies in {group}", page.get_by_role("button", name="Not pulled").count(), len(available))
                for agency, value in available:
                    w.tap(agency, wait=35)
                    w.see("How to get it today")
                    w.tap("Pull a copy", wait=45)
                    w.see("Getting your record")
                    if not count:
                        page.clock.fast_forward(590)
                        w.see("Verified")
                        w.expect("identity is checked before the record arrives", w.held("Done"), False)
                    page.clock.fast_forward(1400)
                    w.see("Your copy")
                    w.see("Pulled into wallet")
                    w.visible(page.get_by_text(value, exact=True)).wait_for()
                    if agency == "Social Security":
                        w.expect("only Jordan has family here", page.get_by_text("Sam Rivera and Mia Rivera").count(), int(person == "Jordan"))
                        w.in_view("2023")
                    if agency in ("Social Security", "State DMV", "Census Bureau", "Department of Education"):
                        w.tap_label("About this record", wait=60)
                        w.see("How to get it today")
                        w.see("At the agency")
                        w.see("In wallet")
                        w.expect("the source cannot replace a current copy", w.held("Pull a copy"), False)
                        w.tap("Back to your copy", wait=60)
                        w.see("Your copy")
                    check_copy(w, agency, value)
                    w.step(f"{person} reads and downloads {agency}")
                    w.tap_label("Back", wait=35)
                    for _ in range(40):
                        if w.at("/record-list"):
                            break
                        page.wait_for_timeout(50)
                    w.expect("Back returns to the agency list", w.at("/record-list"), True)
                    count += 1
                w.expect(f"all of {group} saved", page.get_by_role("button", name="In wallet").count(), len(available))
                w.tap_label("Back", wait=35)
            w.expect(f"{person} pulled all available files", count, total)
            w.tap_label(f"Documents · {total}")
            w.expect("one copy per source", page.get_by_role("button", name="In wallet").count(), total)
            w.tap("Earnings and family" if person == "Jordan" else "Name and earnings")
            w.see("$74,820" if person == "Jordan" else "$46,250")
            w.expect("opening a copy does not pull again", w.held("Pull a copy"), False)
            w.tap_label("Back")
            record_tab(w, "Activity")
            w.expect("all pulls recorded once", page.get_by_text("Pulled", exact=True).count(), total)
            w.expect("exports in Activity", page.get_by_text("Exported", exact=True).count(), total + (10 if person == "Jordan" else 4))
            w.expect("no new sharing", page.get_by_role("button", name="End sharing with").count(), 1)
            record_tab(w, "Home")
            w.tap_label("Account and settings")
            w.tap("Start over")
            record_tab(w, "Records")
            w.see("Documents · 0")
            record_tab(w, "Activity")
            w.expect("reset clears pull history", page.get_by_text("Pulled", exact=True).count(), 0)
    finally:
        page.emulate_media(reduced_motion="no-preference")


def open_file(w: Wallet, agency):
    group = next(group for group, rows in RECORDS.items() if any(row[0] == agency for row in rows))
    w.tap(group, wait=45)
    w.tap(agency, wait=45)
    if w.held("Pull a copy"):
        w.tap("Pull a copy", wait=55)
        w.page.clock.fast_forward(1450)
    w.see("Pulled into wallet")


def leave_file(w: Wallet):
    w.tap_label("Back", wait=45)
    w.tap_label("Back", wait=45)
    w.expect("back at the directory", w.at("/records"), True)


def approve_record(w: Wallet, button, recipients=1, result="Request approved"):
    page = w.page
    w.tap(button, wait=50)
    w.see("Waiting for answers")
    page.clock.fast_forward(550)
    w.see("Confirmed")
    w.expect("the source answers first", page.get_by_text("Received", exact=True).count(), 0)
    page.clock.fast_forward(1600)
    w.see(result)
    if result == "Request approved":
        w.expect("receivers answered", page.get_by_text("Received", exact=True).count(), recipients)
    w.see("Done")
    w.expect("no personal values in the route", any(s in page.url for s in ("Jordan", "Casey", "Rivera", "Morgan", "1988", "1996", "74%2C820")), False)


def receipt_fields(w: Wallet):
    receipt = w.page.get_by_role("region", name="Request approved", exact=True)
    lines = [s.strip() for s in receipt.inner_text().splitlines()]
    return lines[lines.index("ONE TIME") + 1:lines.index("Your receipt is in Activity.")]


def check_one_time_receipt(w: Wallet, source, jordan):
    person = "Jordan Rivera" if jordan else "Casey Morgan"
    service = ["Branch", "Navy", "Service began", "Sep 1, 2008", "Service ended", "Aug 31, 2014"] if jordan else ["Status", "Active duty", "Service began", "Jul 10, 2017"]
    expected = {
        "SSA": ["Name", person],
        "USPS": ["Mailing address", "68 Elkstone Dr, Ogden, UT 84403" if jordan else "56 Pinewind Ct, Fayetteville, NC 28303"],
        "IRS": ["Tax year", "2025", "Adjusted gross income", "$72,410" if jordan else "$45,050"],
        "Defense": ["Name", person] + service,
        "Medicare": ["Part A · hospital", "Jul 1, 2022", "Part B · medical", "Jul 1, 2022", "Coverage", "Active"],
        "VA": ["Combined rating", "40%", "Effective date", "Aug 1, 2025"],
    }
    w.expect(f"exact fields sent by {source}", receipt_fields(w), expected[source])


def approvals(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                record_tab(w, "Home")
                choose_casey(w)
            record_tab(w, "Forms")
            inbox = page.get_by_role("tabpanel").get_by_role("button").evaluate_all("items => items.map(item => item.ariaLabel)")
            w.expect("IRS first in the inbox", [label for label in inbox if not label.startswith(("Apply for", "Replace a"))][0], IRS_REQUEST)
            w.tap_label(IRS_REQUEST)
            w.see("IRS request")
            w.see("From Social Security")
            w.see("The IRS is checking income" if jordan else "The IRS wants to update your name")
            w.see("Requested")
            w.see("Updates")
            w.expect("once by default", page.get_by_role("radio", name="Once", checked=True).count(), 1)
            w.see("$74,820" if jordan else "$46,250")
            w.expect("only one earnings year", page.get_by_role("switch", name="earnings").count(), 1)
            w.expect("family is opt-in", page.get_by_role("switch", name="Share Family link", checked=False).count(), int(jordan))
            w.tap_label("Share Name", exact=True)
            w.in_view("Name is needed")
            page.get_by_role("button", name="Approve once", disabled=True).click(force=True)
            w.see("Name is needed")
            w.tap_label("Close")
            w.expect("closing defers", w.held(IRS_REQUEST), True)
            w.tap_label(IRS_REQUEST)
            if jordan:
                w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            w.in_view("No new children or years.")
            approve_record(w, "Approve updates")
            w.see("Sam Rivera and Mia Rivera" if jordan else "Casey Morgan")
            w.tap("Done")
            w.expect("answered requests leave the inbox", w.held(IRS_REQUEST), False)
            record_tab(w, "Activity")
            w.tap_label("See details · SSA to IRS")
            w.see("2025 earnings · $74,820" if jordan else "2025 earnings · $46,250")
            w.expect("family on the receipt", page.get_by_text("Parent of · Sam Rivera and Mia Rivera").count(), int(jordan))
            w.tap_label("End sharing SSA to IRS", wait=420)
            w.see("Updates ended today")
            w.expect("no active IRS share", w.held("End sharing SSA to IRS"), False)
            w.tap("Undo")
            w.tap_label("End sharing SSA to IRS", wait=420)
            w.see("Updates ended today")
            w.step(f"{person} ends requested SSA updates")
            record_tab(w, "Forms")
            requests = [
                ("Department of Education. Name from Social Security", "SSA"),
                ("Department of Education. Income from the IRS", "IRS"),
                ("Veterans Affairs. Service dates from Defense" if jordan else "Department of Education. Active duty status from Defense", "Defense"),
                (IRS_ADDRESS, "USPS"),
            ]
            if jordan:
                requests.extend([
                    (VA_ADDRESS, "USPS"),
                    ("State DMV. Disability rating from VA", "VA"),
                    ("Veterans Affairs. Coverage dates from Medicare", "Medicare"),
                ])
            for label, source in requests:
                w.tap_label(label, exact=True)
                if source == "IRS":
                    w.see("FAFSA has its own consent process")
                    w.expect("tax data is one time only", w.held("Ongoing"), False)
                    w.expect("no wages with income", page.locator('[role="region"]:not([inert])').get_by_text("W-2 wages").count(), 0)
                if source == "Defense":
                    w.tap_label("Share Name", exact=True)
                    w.in_view("Name is needed")
                    w.expect("cannot grant without name", page.get_by_role("button", name="Approve once", disabled=True).count(), 1)
                    w.tap_label("Close")
                    w.tap_label(label, exact=True)
                approve_record(w, "Approve once")
                check_one_time_receipt(w, source, jordan)
                w.step(f"{person} approves {label.split('.')[0]} request for {source}")
                w.tap("Done", wait=60)
                w.expect("request handled once", w.held(label), False)
            record_tab(w, "Activity")
            w.expect("one receipt per decision including ended", page.get_by_role("button", name="See details ·").count(), len(requests) + 1)
            w.expect("no ongoing grants for one-time requests", page.get_by_role("button", name="End sharing").count(), 1)
            w.expect("approval needs no saved copy", page.get_by_text("Pulled", exact=True).count(), 0)
            record_tab(w, "Records")
            w.see("Documents · 0")
            w.step(f"{person} answers without pulling")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def exceptions(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                record_tab(w, "Home")
                choose_casey(w)
            record_tab(w, "Forms")
            w.tap_label(IRS_REQUEST)
            w.tap("Decline")
            w.expect("decline clears the IRS request", w.held(IRS_REQUEST), False)
            w.expect("other IRS requests stay open", w.held(IRS_ADDRESS), True)
            w.tap_label("Internal Revenue Service. Household answers")
            w.see("Not allowed")
            w.see("Title 13, section 9")
            w.expect("no way to grant access", w.held("Approve"), False)
            w.tap("Your mailing address")
            w.see("Mail forwarding")
            w.expect("the alternative requires a separate pull", w.held("Pull a copy"), True)
            w.tap_label("Back")
            w.tap("Your own age search")
            w.see("Age search transcript")
            w.tap("Pull a copy", wait=55)
            page.clock.fast_forward(1500)
            w.see("Pulled into wallet")
            w.expect("personal transcript can be exported", "Census Bureau" in pdf_text(download(w)), True)
            w.tap_label("Back")
            w.tap("Dismiss request")
            w.expect("dismissed request is gone", w.held("Internal Revenue Service. Household answers"), False)
            w.tap("Proof of residence")
            approve_record(w, "Approve if accepted", result="Not accepted")
            w.see("No address was shared")
            w.expect("no address on the refusal", page.get_by_role("region", name="Not accepted").get_by_text("Example").count(), 0)
            w.tap("Done")
            record_tab(w, "Records")
            open_file(w, "State DMV")
            wrong = "04/21/1988" if jordan else "09/13/1996"
            right = "04/12/1988" if jordan else "09/03/1996"
            w.see(wrong)
            w.see(f"Your passport shows {right}")
            leave_file(w)
            record_tab(w, "Forms")
            w.tap("Birth date from your passport")
            w.see(right)
            approve_record(w, "Approve once", result="In review")
            w.see("The DMV will review the date")
            w.expect("only the passport date goes to review", page.get_by_role("region", name="In review").get_by_text(wrong, exact=True).count(), 0)
            w.tap("Done")
            record_tab(w, "Records")
            open_file(w, "State DMV")
            w.see("Correction in review")
            w.see(wrong)
            leave_file(w)
            record_tab(w, "Activity")
            for decision, title in [("Declined", "IRS request"), ("Blocked", "IRS request"), ("Refused", "USPS to DMV"), ("In review", "State Dept. to DMV")]:
                header = page.get_by_text(title, exact=True).locator("..")
                w.expect(decision, header.get_by_text(decision, exact=True).count(), 1)
            w.expect("three decisions share nothing", page.get_by_text("Nothing shared", exact=True).count(), 3)
            w.tap_label("See details · USPS to DMV")
            w.expect("blocked and declined have no data receipt", page.get_by_role("button", name="See details · SSA to IRS").count(), 0)
            w.expect("no household data receipt", page.get_by_text("Census to IRS", exact=True).count(), 0)
            w.expect("no address in refusal", page.get_by_text("Mailing address ·").count(), 0)
            w.expect("no grants", page.get_by_role("button", name="End sharing").count(), 1)
            w.step(f"{person} limits and correction")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def pull_again(w: Wallet):
    w.tap_label("About this record")
    w.see("New version")
    w.tap("Pull a new copy", wait=55)
    w.page.clock.fast_forward(1500)
    w.see("Pulled into wallet")
    w.expect("copy caught up", w.held("Pull a new copy"), False)


def mismatch_cases(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                choose_casey(w)
            label = "Addresses differ" if jordan else "Names differ"
            source = "USPS" if jordan else "SSA"
            old = "419 Flintleaf Ln, Provo, UT 84604" if jordan else "Casey Whitfield"
            current = "68 Elkstone Dr, Ogden, UT 84403" if jordan else "Casey Morgan"
            other = "VA" if jordan else "Education"
            w.in_view(label, one_line=True)
            record_tab(w, "Records")
            open_file(w, "Internal Revenue Service")
            w.see(old)
            leave_file(w)
            record_tab(w, "Home")
            w.tap(label)
            w.see(current)
            w.see(old)
            w.tap(f"View {source} record")
            w.tap("Pull a copy", wait=55)
            page.clock.fast_forward(1500)
            w.see("Pulled into wallet")
            w.tap_label("Back")
            w.expect("comparison is read-only", page.get_by_role("switch").count(), 0)
            w.expect("two requests", page.get_by_text("Review request", exact=True).count(), 2)
            w.tap("Internal Revenue Service")
            w.see("IRS request")
            w.tap_label("Close")
            w.see(old)
            w.expect("an unapproved change matches no files", page.get_by_text("Matches", exact=True).count(), 0)
            w.tap("Internal Revenue Service")
            if not jordan:
                w.tap_label("Share 2025 earnings")
            approve_record(w, "Approve once")
            w.expect("only the differing field", receipt_fields(w), ["Mailing address" if jordan else "Name", current])
            w.tap("Done")
            w.expect("only IRS matches", page.get_by_text("Matches", exact=True).count(), 1)
            w.see(old)
            w.tap_label("Back")
            w.tap(label)
            w.tap("Veterans Affairs" if jordan else "Department of Education")
            if jordan:
                w.tap_label("Ongoing", exact=True)
            approve_record(w, "Approve updates" if jordan else "Approve once")
            w.tap("Done")
            w.see("These offices now agree")
            w.expect("all files agree", page.get_by_text("Matches", exact=True).count(), 2)
            w.tap("Done")
            w.expect("wallet clears the difference", w.held(label), False)
            record_tab(w, "Activity")
            if jordan:
                w.tap_label(f"End sharing {source} to {other}", wait=440)
                w.see("Updates ended today")
            else:
                w.expect("name review has no ongoing access", w.held(f"End sharing {source} to {other}"), False)
            record_tab(w, "Records")
            w.tap("Income and work")
            w.expect("prior copy marked as old", w.held("New version"), True)
            w.tap("Internal Revenue Service")
            w.see(old)
            w.see("Older copy")
            saved = pdf_text(download(w))
            w.expect("saved PDF keeps the old value", old in saved and current not in saved, True)
            w.tap_label("About this record")
            w.see("New version")
            w.see("Updated Dec 13, 2026")
            w.tap_label("Close")
            w.see(old)
            pull_again(w)
            copy = page.get_by_role("region", name="Your copy", exact=True)
            w.expect("new version shows the current value", copy.get_by_text(current, exact=True).count(), 1)
            w.expect("new version has replaced the old", copy.get_by_text(old, exact=True).count(), 0)
            refreshed = pdf_text(download(w))
            w.expect("refreshed PDF keeps the new value", current in refreshed and old not in refreshed, True)
            leave_file(w)
            w.see("Documents · 2")
            open_file(w, "Veterans Affairs" if jordan else "Department of Education")
            w.see(current)
            leave_file(w)
            record_tab(w, "Home")
            w.expect("ending future updates keeps the correction", w.held(label), False)
            w.person()
            w.see(old)
            w.tap_label("Back")
            record_tab(w, "Records")
            open_file(w, "State DMV")
            leave_file(w)
            record_tab(w, "Home")
            w.in_view("Dates differ", one_line=True)
            w.tap("Dates differ")
            w.see("Your passport shows")
            w.tap_label("Back")
            record_tab(w, "Forms")
            w.tap("Birth date from your passport")
            approve_record(w, "Approve once", result="In review")
            w.tap("Done")
            record_tab(w, "Home")
            w.in_view("Date in review", one_line=True)
            w.tap("Date in review")
            w.see("Correction in review")
            w.see("04/21/1988" if jordan else "09/13/1996")
            w.expect("only an export action", w.held("Approve once"), False)
            w.tap_label("Back")
            w.tap_label("Account and settings")
            w.tap("Start over")
            w.see(label)
            record_tab(w, "Records")
            w.see("Documents · 0")
            record_tab(w, "Home")
            w.step(f"{person} compares and fixes two files")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def confirm_home(w: Wallet, new):
    w.person()
    w.tap("Change your current address")
    w.tap(new)
    w.tap("Send the letter")
    w.expect("unconfirmed address cannot be forwarded", w.held("USPS request"), False)
    w.tap("Confirm with the letter")
    w.tap("USPS request")
    w.see("From Verified person")
    w.see(new)


def update_cases(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                choose_casey(w)
            recipient = "VA" if jordan else "IRS"
            first = "31 Bluffpine Rd, Logan, UT 84321" if jordan else "121 Salalwood Pl, Tacoma, WA 98402"
            second = "127 Sagehill Ct, Sandy, UT 84092" if jordan else "793 Mesa Cove Dr, El Paso, TX 79902"
            record_tab(w, "Records")
            open_file(w, "U.S. Postal Service")
            leave_file(w)
            record_tab(w, "Forms")
            for request in ([IRS_ADDRESS, VA_ADDRESS] if jordan else [IRS_ADDRESS]):
                w.tap_label(request, exact=True)
                w.tap_label("Ongoing", exact=True)
                approve_record(w, "Approve updates")
                w.tap("Done")
            record_tab(w, "Activity")
            if jordan:
                w.tap_label("End sharing USPS to IRS", wait=440)
                w.see("Updates ended today")
            w.expect("only this recipient remains", w.held(f"End sharing USPS to {recipient}"), True)
            if jordan:
                record_tab(w, "Records")
                w.tap("Identity and addresses")
                w.see("Updates only to VA")
                w.tap("U.S. Postal Service")
                w.tap_label("About this record")
                w.see("Updates only to VA")
                w.tap("Back to your copy")
                leave_file(w)
            record_tab(w, "Home")
            confirm_home(w, first)
            w.see(f"{recipient} will also get this address")
            w.tap_label("Close")
            w.go_back("login")
            w.tap_label("Back")
            record_tab(w, "Activity")
            w.expect("confirming a move alone sends nothing", page.get_by_text("Automatic update ·").count(), 0)
            record_tab(w, "Forms")
            w.tap("Confirmed address for mail forwarding")
            approve_record(w, "Approve once", 2)
            w.see("Approved address update")
            w.tap("Done")
            w.expect("order matches", w.held("Confirmed address for mail forwarding"), False)
            record_tab(w, "Activity")
            w.expect("one automatic receipt", page.get_by_text("Automatic update ·").count(), 1)
            w.tap_label(f"See details · USPS update to {recipient}")
            w.see(f"Mailing address · {first}")
            if jordan:
                w.expect("no update to the IRS", page.get_by_text("USPS update to IRS").count(), 0)
            w.tap_label(f"End sharing USPS to {recipient}", wait=420)
            record_tab(w, "Home")
            confirm_home(w, second)
            w.see("Only USPS gets this address")
            w.tap("Approve once", wait=70)
            w.tap_label("Close", wait=45)
            page.clock.fast_forward(2100)
            record_tab(w, "Activity")
            w.expect("closing keeps approval", page.get_by_text("Wallet to USPS", exact=True).count(), 2)
            w.expect("ending prevents a second update", page.get_by_text("Automatic update ·").count(), 1)
            record_tab(w, "Records")
            open_file(w, "U.S. Postal Service")
            pull_again(w)
            w.see(second)
            leave_file(w)
            open_file(w, "Veterans Affairs" if jordan else "Internal Revenue Service")
            w.see(first)
            w.expect("no second address at the receiver", page.get_by_role("region", name="Your copy").get_by_text(second).count(), 0)
            leave_file(w)
            if jordan:
                open_file(w, "Internal Revenue Service")
                w.see("68 Elkstone Dr, Ogden, UT 84403")
                leave_file(w)
            record_tab(w, "Home")
            w.step(f"{person} updates and stops forwarding")
            w.tap_label("Account and settings")
            w.tap("Start over")
            record_tab(w, "Forms")
            w.tap_label(IRS_REQUEST)
            w.tap_label("Ongoing", exact=True)
            w.tap("Approve updates", wait=55)
            w.tap_label("Close", wait=45)
            w.expect("no second decision in flight", w.held(IRS_REQUEST), False)
            record_tab(w, "Home")
            w.tap_label("Account and settings", wait=45)
            w.tap("Start over", wait=45)
            page.clock.fast_forward(2500)
            record_tab(w, "Activity")
            w.expect("no grant after reset", w.held("End sharing SSA to IRS"), False)
            w.expect("no receipt after reset", w.held("See details ·"), False)
            record_tab(w, "Home")
            w.step(f"{person} resets during an approval")
            record_tab(w, "Forms")
            w.tap_label(IRS_ADDRESS)
            w.tap_label("Ongoing", exact=True)
            approve_record(w, "Approve updates")
            w.tap("Done")
            record_tab(w, "Home")
            confirm_home(w, first)
            w.tap("Approve once", wait=50)
            w.tap_label("Close", wait=50)
            # Quickly, so the approval ends while the order is still on its way.
            page.locator("#tab-Activity").click()
            w.tap_label("End sharing USPS to IRS", wait=100)
            page.clock.fast_forward(2300)
            w.expect("the new order reached USPS", page.get_by_text("Wallet to USPS", exact=True).count(), 1)
            w.expect("recheck approval before delivery", page.get_by_text("Automatic update ·").count(), 0)
            record_tab(w, "Records")
            open_file(w, "Internal Revenue Service")
            w.expect("revoked address was never received", first in pdf_text(download(w)), False)
            leave_file(w)
            record_tab(w, "Home")
            w.step(f"{person} ends updates before delivery")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def earnings_year(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                choose_casey(w)
            name = "Jordan Rivera" if jordan else "Casey Morgan"
            amounts = {"2024": "$69,560" if jordan else "$42,180", "2023": "$61,300" if jordan else "$38,460"}
            for year, amount in amounts.items():
                record_tab(w, "Forms")
                w.tap_label(IRS_REQUEST)
                w.expect("starts with the latest year", page.get_by_role("radio", name="2025", checked=True).count(), 1)
                w.tap_label(year, exact=True)
                w.in_view(f"{year} earnings")
                w.in_view(amount)
                w.tap_label(f"Share {year} earnings")
                w.expect("year choice hidden when withholding earnings", w.held("Earnings year"), False)
                w.tap_label(f"Share {year} earnings")
                w.expect("chosen year restored", page.get_by_role("radio", name=year, checked=True).count(), 1)
                w.in_view("The IRS already gets wage reports")
                approve_record(w, "Approve once")
                w.expect("one year and no family", receipt_fields(w), ["Name", name, f"{year} earnings", amount])
                w.tap("Done")
                record_tab(w, "Activity")
                w.expect("one receipt", page.get_by_role("button", name="See details · SSA to IRS").count(), 1)
                w.tap_label("See details · SSA to IRS")
                w.see(f"{year} earnings · {amount}")
                w.expect("most recent year withheld", page.get_by_text("2025 earnings").count(), 0)
                w.expect("other year withheld", page.get_by_text(("2024" if year == "2023" else "2023") + " earnings").count(), 0)
                w.step(f"{person} approves only {year}")
                record_tab(w, "Home")
                w.tap_label("Account and settings")
                w.tap("Start over")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def family_scope(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                choose_casey(w)
            child = "Leo" if jordan else "Avery"
            family = "Sam Rivera, Mia Rivera and Leo Rivera" if jordan else "Avery Morgan"
            record_tab(w, "Records")
            open_file(w, "Social Security")
            leave_file(w)
            record_tab(w, "Forms")
            w.tap_label(IRS_REQUEST)
            if jordan:
                w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            approve_record(w, "Approve updates")
            w.tap("Done")
            record_tab(w, "Home")
            w.tap("Add a credential or relationship")
            w.tap("A child")
            w.tap("Agree and check records", wait=55)
            page.clock.fast_forward(2300)
            w.tap(f"Add {child} to Family")
            w.tap("See your family")
            w.tap("Done")
            record_tab(w, "Activity")
            w.expect("no later delivery", page.get_by_role("button", name="See details · SSA").count(), 1)
            w.tap_label("See details · SSA to IRS")
            w.expect("a new child has no grant", page.get_by_text("Parent of · " + family, exact=True).count(), 0)
            w.expect("original approval unchanged", page.get_by_text("Parent of · Sam Rivera and Mia Rivera", exact=True).count(), int(jordan))
            w.tap_label("End sharing SSA to IRS", wait=440)
            record_tab(w, "Records")
            w.tap("New version available")
            w.expect("only the original copy", page.get_by_role("region", name="Your copy").get_by_text(family, exact=True).count(), 0)
            w.expect("old PDF keeps the previous family", child in pdf_text(download(w)), False)
            pull_again(w)
            w.see(family)
            w.expect("updated PDF has the new family", child in pdf_text(download(w)), True)
            w.tap_label("Back")
            record_tab(w, "Forms")
            w.tap_label("Internal Revenue Service. New review of your Social Security record")
            w.expect("family is still opt-in", page.get_by_role("switch", name="Share Family link", checked=False).count(), 1)
            w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            w.in_view("No new children or years")
            approve_record(w, "Approve updates")
            page.get_by_role("region", name="Request approved").get_by_text(family, exact=True).wait_for()
            w.tap("Done")
            record_tab(w, "Activity")
            w.expect("two approvals", page.get_by_role("button", name="See details · SSA to IRS").count(), 2)
            w.expect("one grant", page.get_by_role("button", name="End sharing SSA to IRS").count(), 1)
            w.tap_label("End all sharing")
            w.see("Nothing is shared right now.")
            w.tap("Undo")
            w.expect("only the new scope is active", page.get_by_role("button", name="End sharing SSA to IRS").count(), 1)
            w.tap_label("End sharing SSA to IRS", wait=420)
            record_tab(w, "Home")
            w.step(f"{person} chooses a new family link")
    finally:
        page.emulate_media(reduced_motion="no-preference")


CAMERA_SPY = r"""
(() => {
  const media = navigator.mediaDevices;
  window.__camera = { calls: 0, tracks: [], reason: null, frame: null };
  if (!media?.getUserMedia) return;
  const open = media.getUserMedia.bind(media);
  media.getUserMedia = async (options) => {
    const camera = window.__camera;
    camera.calls++;
    camera.options = options;
    try {
      const stream = await open(options);
      camera.tracks.push(...stream.getTracks());
      return stream;
    } catch (error) {
      camera.reason = error.name;
      throw error;
    }
  };
})();
"""


def open_clip(w: Wallet, app):
    """The first hand-off offers Login’s App Clip over the app that asked. It asks for no face, because a clip can’t."""
    card = w.shell.get_by_role("dialog", name="Login App Clip")
    expect(card).to_contain_text(f"Check your ID once for {app}")
    w.expect("no face check before there is a passkey", w.page.get_by_label("Face ID", exact=True).count(), 0)
    card.get_by_role("button", name="Open", exact=True).click()
    w.page.opened("login")


def sign_in(w: Wallet):
    page = w.page
    w.app("irs")
    w.see("Sign in to your account")
    w.expect("no tax data before sign-in", page.get_by_text("Account balance", exact=True).count(), 0)
    w.expect("no cards before proof", w.order(), [])
    w.expect("no tabs before proof", page.get_by_role("tab").count(), 0)
    w.tap_label("Continue with Login.gov")
    open_clip(w, "the IRS")
    w.see("Verify your identity")


def account_home(w: Wallet, name):
    page = w.page
    page.opened("irs")
    w.see("Welcome, " + name)
    w.see("Account Home")
    w.see("Total amount owed")
    w.see("$0.00")
    w.see("$640.00" if name == "Casey Morgan" else "$1,284.00")
    w.expect("no questions before IRS account", w.held("Use Utah digital identity"), False)
    w.expect("sign out available", w.held("Sign out"), True)
    w.expect("wallet tabs stay inside Login", page.get_by_role("tab").count(), 0)
    w.expect("no name in link", name.split()[0] in page.url, False)


def open_wallet(w: Wallet, name):
    account_home(w, name)
    w.step(f"{name} at the IRS", 650)
    w.tap("Login app")
    w.page.opened("login")
    w.landed()
    w.see("Sign in to the IRS")
    w.step("wallet after verification", 1800)
    w.expect("return to Wallet", w.at(""), True)
    w.expect("one wallet navigation after verification", w.page.locator('[role="tablist"]').count(), 1)
    cards = ["passport", "license", "cac"] if name == "Casey Morgan" else ["passport", "license", "veteran", "employee"]
    w.expect("right wallet unlocked", w.order(), cards)
    w.see(name)


def prove_utah(w: Wallet, height=844, review=False):
    page = w.page
    page.set_viewport_size({"width": 390, "height": height})
    page.goto(w.url + "?start=utah")
    w.see("Sign in to your account")
    w.step("IRS sign-in", 500)
    sign_in(w)
    w.see("No selfie or photo of your ID.")
    w.see("This phone saves a passkey, so next time it’s just Face ID.")
    w.in_view("Other ways to verify")
    w.step("unverified in Utah", 700)
    w.tap("Use Utah digital identity")
    w.see("Request from Login.gov")
    w.see("State-endorsed digital identity")
    if review:
        w.tap("See the data fields")
        w.see("these names follow the mobile license standard")
        w.see("Your phone’s wallet")
        w.see("org.iso.18013.5.1.mDL")
        w.see("ISO/IEC TS 18013-7:2025")
        page.keyboard.press("Tab")
        page.keyboard.press("Tab")
        w.expect("field list reachable by keyboard", page.evaluate("document.activeElement.ariaLabel"), "Credential field list")
        page.keyboard.press("End")
        w.in_view("ISO/IEC TS 18013-7:2025")
        for field in ("given_name", "family_name", "birth_date", "document_number", "expiry_date", "portrait",
                      "resident_address", "driving_privileges", "sex", "height", "eye_colour", "age_over_21"):
            expect(page.get_by_text(field, exact=True)).to_have_count(1)
        w.key_button("Done")
        w.tap("Verify another way")
        w.see("Other ways to verify")
        w.tap_label("Close")
        w.see("Verify your identity")
        w.tap("Use Utah digital identity")
        w.tap("Don’t share")
        w.see("Verify your identity")
        w.expect("no proof on refusal", w.order(), [])
        w.tap("Use Utah digital identity")
    w.step("wallet request from Login.gov", 550)
    w.in_view("Your photo, address and driving privileges stay here.")
    w.in_view("Utah isn’t told where or when you use this.")
    w.in_view("Don’t share")
    w.in_view("Verify another way")
    w.expect("the photo is not requested", w.held("License photo"), False)
    w.tap("Share with Login.gov")
    w.see("Shared with Login.gov")
    w.see("Checking Utah’s signature")
    w.see("No selfie or photo of your ID is needed.")
    w.in_view("Verify another way")
    w.step("checking Utah’s signature", 200)
    w.see("Utah’s signature verified")
    w.see("Identity verified by Login.gov")
    w.expect("no selfie step", w.held("Take selfie and sign in"), False)
    w.expect("the camera is never requested", page.evaluate("window.__camera.calls"), 0)
    w.expect("no video", page.locator("video").count(), 0)
    w.step("identity verified", 300)
    open_wallet(w, "Jordan Rivera")


def irs(w: Wallet):
    page = w.page
    w.tap("Activity")
    w.see("Verified name, IAL2 and IRS account link")
    w.expect("one Activity panel after verification", page.locator("#panel-Activity").count(), 1)
    w.expect("one IRS session", page.get_by_text("Signed in", exact=True).count(), 1)
    w.expect("no ongoing share", w.held("End sharing with IRS online account"), False)
    w.expect("session can be ended", w.held("End session at IRS"), True)
    w.see("Passkey saved")
    w.section("Forms")
    w.expect("no pending IRS request", w.held("IRS online account. Asks"), False)
    w.home()
    w.step("IRS sign-in recorded")


def utah(w: Wallet):
    page = w.page
    prove_utah(w, 664, review=True)
    irs(w)
    w.card("license")
    w.see("Utah issued this license. Only Utah can replace or revoke it. Your Utah digital identity stays in your phone’s wallet.")
    w.step("the license names its issuer", 300)
    w.tap_label("Back")
    w.person()
    w.see("Utah’s signature checked · no selfie")
    w.step("the verified card says how", 300)
    w.tap_label("Back")
    w.tap_label("Account and settings")
    w.tap("Start unverified")
    sign_in(w)
    w.tap_label("Account and settings")
    w.tap("Skip to already verified")
    w.landed()
    w.expect("preset has no proof prompt", w.held("IRS online account"), False)
    w.step("return to a verified start", 900)
    for change, expected in [
        ("SubtleCrypto.prototype.verify = async () => false", "didn’t pass the check"),
        ("Object.defineProperty(crypto, 'subtle', {value: undefined})", "can’t check the signature"),
    ]:
        page.goto(w.url + "?start=first")
        sign_in(w)
        page.evaluate(change)
        w.tap("Use Utah digital identity")
        w.tap("Share with Login.gov")
        w.see(expected)
        w.expect("failed signature cannot unlock", w.held("Identity verified by Login.gov"), False)
        w.tap("Choose another way")
        w.see("Other ways to verify")
        w.expect("failed proof stays empty", w.order(), [])
        w.step("signature failure returns to choices")
    page.goto(w.url + "?start=first")
    sign_in(w)
    w.tap("Use Utah digital identity")
    w.tap("Share with Login.gov")
    w.see("Checking Utah’s signature")
    w.tap_label("Close")
    w.see("Verify your identity")
    page.wait_for_timeout(4500)
    w.expect("closing the check leaves the app locked", w.order(), [])
    w.see("Verify your identity")
    w.tap("Cancel and return to IRS")
    w.see("Sign in to your account")
    w.step("proof canceled before sign-in")


def hand_over(w: Wallet, height=844, keyboard=False):
    """Opens the start where a Trump Account was claimed in Treasury's app, and hands over to Login.gov."""
    page = w.page
    page.set_viewport_size({"width": 390, "height": height})
    page.goto(w.url + "?start=trump")
    w.see("Mia’s account is claimed")
    page.get_by_text("Hold to choose a person").wait_for(state="detached")
    w.expect("the Trump Accounts app is not the IRS", page.get_by_text("Sign in to your account").count(), 0)
    w.expect("no cards before proof", w.order(), [])
    w.expect("no tabs before proof", page.get_by_role("tab").count(), 0)
    if keyboard:
        w.key_button("Add to Login.gov")
    else:
        w.tap_label("Add to Login.gov", exact=True)
    open_clip(w, "Trump Accounts")
    w.see("Use Treasury’s ID check")
    w.expect("still unverified at Login.gov", w.order(), [])


def agree(w: Wallet):
    page = w.page
    w.tap("Agree and verify")
    w.see("Checking Treasury’s signature")
    w.see("Treasury’s signature verified")
    w.see("Identity verified by Login.gov")
    w.see("You are verified")
    w.expect("the result is its own screen", w.at("/vouch-done"), True)
    w.expect("the camera is never requested", page.evaluate("window.__camera.calls"), 0)
    w.expect("no video", page.locator("video").count(), 0)


def trump(w: Wallet):
    """A parent who claimed a Trump Account in Treasury's app adds it to Login.gov and is verified on that check."""
    page = w.page
    jordan = ["family", "refund"]
    for height in (844, 664):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?start=trump")
        w.see("Mia’s account is claimed")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")
        w.see("You verified your identity here with a photo ID and a selfie.")
        w.see("Jordan Rivera, parent")
        expect(page.get_by_role("button", name="Add to Login.gov", exact=True), f"the hand-off is on screen at {height}").to_be_in_viewport(ratio=1)
        whole = page.locator('[role="region"]:not([inert])').evaluate_all("els => els.map(el => el.innerText).join(' ')")
        w.expect("no Social Security or account number in Treasury's app", bool(re.search(r"\d{3}-\d{2}-\d{4}|\d{9,}", whole)), False)
        w.step(f"account claimed in Trump Accounts, {height}", 700)
        w.tap("What does Login.gov get?")
        w.see("It does not get your ID photo, your selfie, a Social Security number or the account number.")
        w.tap("Do I have to?")
        w.see("Mia’s account stays claimed either way")
        w.step(f"what the hand-off sends, {height}", 300)

        hand_over(w, height)
        w.expect("the partner beside Login.gov is Trump Accounts", page.get_by_role("img", name="Trump Accounts", exact=True).locator("visible=true").count(), 1)
        w.expect("the IRS is not named as the partner", page.get_by_role("img", name="IRS", exact=True).locator("visible=true").count(), 0)
        for label, value in [("Your name", "Jordan Rivera"), ("Date of birth", "04/12/1988"), ("ID check", "Photo ID and selfie · today"),
                             ("Account", "Mia Rivera’s Trump Account, which you manage")]:
            expect(page.get_by_text(label, exact=True).locator("visible=true")).to_have_count(1)
            expect(page.get_by_text(value, exact=True).locator("visible=true")).to_have_count(1)
        w.in_view("Agree and verify")
        w.in_view("Verify another way")
        w.see("Your ID photo, your selfie and every Social Security number stay with Trump Accounts.")
        offer = page.locator('[role="region"]:not([inert])').evaluate_all("els => els.map(el => el.innerText).join(' ')")
        w.expect("no Social Security or account number in the offer", bool(re.search(r"\d{3}-\d{2}-\d{4}|\d{9,}", offer)), False)
        w.step(f"Login.gov offers Treasury’s check, {height}", 500)

        w.tap("Agree and verify")
        w.see("Checking Treasury’s signature")
        w.see("No photo of your ID and no selfie this time.")
        w.in_view("Verify another way")
        w.step(f"checking Treasury’s signature, {height}", 200)
        w.see("Treasury’s signature verified")
        w.see("Identity verified by Login.gov")
        w.expect("the camera is never requested", page.evaluate("window.__camera.calls"), 0)
        w.expect("no video", page.locator("video").count(), 0)
        w.see("You are verified")
        w.see("Mia Rivera · you manage it")
        if height == 844:
            w.in_view("Treasury’s check counted. No second ID check.", one_line=True)
        else:
            w.see("Treasury’s check counted. No second ID check.")
        w.in_view("Open America")
        w.expect("the result is its own screen", w.at("/vouch-done"), True)
        for agency in ("IRS", "Social Security", "Veterans Affairs", "State Department"):
            expect(page.get_by_text(agency, exact=True).locator("visible=true")).to_have_count(1)
        w.step(f"verified on Treasury’s check, {height}", 1500)

        w.tap("Open America")
        w.see("Add a credential or relationship")
        w.expect("return to Wallet", w.at(""), True)
        w.expect("one wallet navigation after verification", page.locator('[role="tablist"]').count(), 1)
        page.wait_for_timeout(1500)
        w.expect("the wallet a verified Jordan has", w.order(), jordan)
        w.expect("no IRS page for someone who came to add an account", page.get_by_text("Welcome, Jordan Rivera").count(), 0)
        w.step(f"wallet after Treasury’s check, {height}", 1800)

    w.card("family")
    w.see("One card for all your children.")
    w.expect("Mia’s account is managed", w.held("Mia Rivera, Trump Account. Treasury · you manage it. Active"), True)
    w.expect("nothing is left to claim", w.held("Mia Rivera, Trump Account. Treasury · $1,000 seed. Claim"), False)
    w.tap_label("Mia Rivera, Trump Account")
    w.see("Who can manage it")
    w.see("The balance and account number stay private.")
    w.step("Mia’s account in the wallet", 900)
    w.tap("Done")
    w.see("One card for all your children.")
    w.tap_label("Back")
    w.tap("Activity")
    activity = page.get_by_role("tabpanel", name="Activity")
    expect(activity.get_by_text("Mia’s account, claimed there and added here", exact=True)).to_have_count(1)
    w.app("login")
    w.tap("Activity")
    activity = page.get_by_role("tabpanel", name="Activity")
    expect(activity.get_by_text("Identity verified", exact=True)).to_have_count(1)
    expect(activity.get_by_text("Trump Accounts ID check · Treasury’s signature checked", exact=True)).to_have_count(1)
    w.expect("no IRS session before any sign-in", activity.get_by_text("IRS online account", exact=True).count(), 0)
    w.expect("the hand-off is not an ongoing share", w.held("End sharing with Trump Accounts"), False)
    w.step("Treasury’s check in Activity", 500)
    w.section("Forms")
    w.expect("the claim is not asked for again", w.held("Trump Accounts. Asks who can manage Mia’s account."), False)
    w.home()
    w.person()
    w.see("Trump Accounts ID check")
    w.see("Signed by Treasury · no second ID check")
    w.step("the verified card says Treasury checked", 300)
    w.tap_label("Back")
    w.tap_label("Account and settings")
    w.see("Now: Trump Account claimed")
    w.tap("Start unverified")
    w.app("america")
    w.see("Messages, benefits and forms from every agency, in one place.")
    w.expect("starting unverified in Login signs America out too", w.order(), [])

    # The same verified account signs in at the IRS, and the IRS asks for no ID.
    hand_over(w, keyboard=True)
    w.key_button("Agree and verify")
    w.see("You are verified")
    w.tap_label("IRS. Sign in now, with no ID check")
    w.see("Sign in to your account")
    w.expect("signed out at the IRS until asked", page.get_by_text("Account balance", exact=True).count(), 0)
    w.tap_label("Continue with Login.gov")
    page.get_by_label("Face ID passed", exact=True).wait_for()
    account_home(w, "Jordan Rivera")
    w.expect("no ID check at the IRS", page.get_by_text("Verify your identity").count(), 0)
    w.expect("Treasury’s check is not offered twice", page.get_by_text("Use Treasury’s ID check").count(), 0)
    w.banner("Was this you?").wait_for()
    w.step("signed in at the IRS on Treasury’s check", 600)
    w.banner("Login now Signed in to IRS just now. Was this you?").click()
    w.tap("Yes, it was me")
    account_home(w, "Jordan Rivera")
    w.tap("View sign-in activity")
    w.see("You confirmed this sign-in")
    w.expect("one IRS session", page.get_by_text("Signed in", exact=True).count(), 1)

    # Another way stays open, and it ends in the wallet with the account, not at the IRS.
    hand_over(w, 664)
    w.tap("Verify another way")
    w.see("Other ways to verify")
    w.expect("the partner is still Trump Accounts", page.get_by_role("img", name="Trump Accounts", exact=True).locator("visible=true").count(), 1)
    w.tap("State ID card")
    w.see("Once verified, the account you claimed is added to America.")
    w.expect("no IRS sign-in is promised", page.get_by_text("to sign in to the IRS").count(), 0)
    w.tap("Use state ID")
    w.see("Identity verified")
    w.see("Opening America")
    w.step("verified another way from Trump Accounts", 350)
    w.see("Add a credential or relationship")
    w.expect("another way ends in the wallet", w.order(), jordan)
    w.expect("another way opens no IRS session", page.get_by_text("Welcome, Jordan Rivera").count(), 0)
    w.tap("Activity")
    activity = page.get_by_role("tabpanel", name="Activity")
    expect(activity.get_by_text("Mia’s account, claimed there and added here", exact=True)).to_have_count(1)
    w.app("login")
    w.tap("Activity")
    activity = page.get_by_role("tabpanel", name="Activity")
    expect(activity.get_by_text("State ID card", exact=True)).to_have_count(1)
    w.expect("Treasury’s check is not claimed when another way was used", activity.get_by_text("Trump Accounts ID check · Treasury’s signature checked").count(), 0)
    w.home()

    # A statement that fails its check verifies nobody, and the usual ways stay open.
    for change, expected in [
        ("SubtleCrypto.prototype.verify = async () => false", "didn’t pass the check"),
        ("Object.defineProperty(crypto, 'subtle', {value: undefined})", "can’t check the signature"),
    ]:
        hand_over(w)
        page.evaluate(change)
        w.tap("Agree and verify")
        w.see(expected)
        w.see("Nothing was accepted.")
        w.expect("a failed signature cannot verify", w.held("Identity verified by Login.gov"), False)
        w.tap("Choose another way")
        w.see("Other ways to verify")
        w.expect("a failed check leaves no wallet", w.order(), [])
        w.step("Treasury signature failure returns to choices")

    hand_over(w)
    w.tap("Agree and verify")
    w.see("Checking Treasury’s signature")
    w.tap_label("Close")
    w.see("Use Treasury’s ID check")
    page.wait_for_timeout(4500)
    w.expect("closing the check leaves the person unverified", w.order(), [])
    w.see("Use Treasury’s ID check")
    w.tap_label("Account and settings")
    w.see("Now: Trump Account claimed")
    w.tap_label("Close")
    w.tap("Cancel and return to Trump Accounts")
    w.see("Mia’s account is claimed")
    w.expect("canceling sends nothing and verifies nobody", w.order(), [])
    w.step("hand-off canceled before agreeing")

    page.emulate_media(reduced_motion="reduce")
    try:
        hand_over(w)
        agree(w)
        w.tap("Open America")
        w.see("Add a credential or relationship")
        w.expect("the same wallet with motion reduced", w.order(), jordan)
        w.step("Treasury’s check with motion reduced", 600)
    finally:
        page.emulate_media(reduced_motion="no-preference")


def sessions(w: Wallet):
    page = w.page
    page.clock.install()
    for casey, name in [(False, "Jordan Rivera"), (True, "Casey Morgan")]:
        if casey:
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(w.url + "?start=casey")
            prove_casey(w)
        else:
            prove_utah(w, 664)
        activate = w.key_button if casey else w.tap_label
        w.tap("Activity")
        activate("Open IRS")
        account_home(w, name)
        for label, content in [("Tax records", "2025 Form 1040"), ("Payments", "No payments"), ("Notices and letters", "no unread notices")]:
            w.tap(label)
            w.see(content)
            w.tap(label)
        w.tap("Sign out")
        w.see("You’re signed out")
        w.step(f"{name} signed out")
        for answer in ["Yes, it was me", "No, sign them out", "End session"]:
            activate("Continue with Login.gov")
            account_home(w, name)
            w.expect("no camera", page.evaluate("__camera.calls"), 0)
            w.expect("no repeated questions", w.held("Share with Login.gov"), False)
            w.banner("Was this you?").wait_for()
            w.step("Login.gov sign-in notification", 550)
            if answer == "End session":
                dismiss = w.shell.get_by_role("button", name="Dismiss notification")
                if casey:
                    dismiss.focus()
                    page.clock.fast_forward(12000)
                    expect(dismiss).to_be_focused()
                    page.keyboard.press("Enter")
                else:
                    dismiss.click()
                expect(dismiss).to_have_count(0)
                w.tap("View sign-in activity")
                w.see("Waiting for your confirmation")
                activate("Review sign-in")
                w.see("No, sign them out")
                w.tap_label("Close")
                w.tap("Activity")
                activate("End session at IRS")
                w.see("Ended in Activity")
                w.expect("session sign-out has no undo", w.held("Undo"), False)
                w.expect("no open session", w.held("End session at IRS"), False)
                w.step("IRS session ended later")
                w.tap("Open IRS")
                w.see("You’re signed out")
                continue
            w.banner("Was this you?").click()
            w.see("Was this you?")
            w.in_view("Yes, it was me")
            w.in_view("No, sign them out")
            w.step("Login.gov sign-in question", 500)
            activate(answer)
            if answer.startswith("Yes"):
                account_home(w, name)
                w.expect("notification dismissed", w.banner("Was this you?").count(), 0)
                w.tap("View sign-in activity")
                w.see("You confirmed this sign-in")
                w.step("confirmed session in Activity")
                w.tap("Open IRS")
                w.tap("Sign out")
            else:
                w.see("We signed them out")
                w.in_view("Review Login.gov activity")
                w.expect("IRS data hidden at once", page.get_by_text("Account balance", exact=True).count(), 0)
                w.expect("no session to sign out again", w.held("Sign out"), False)
                w.step("unrecognized IRS session ended")
                activate("Review Login.gov activity")
                w.see("Reported and signed out")
                w.expect("report leaves no access", w.held("End session at IRS"), False)
                w.tap("Open IRS")
                w.see("We signed them out")
        activate("Continue with Login.gov")
        w.banner("Was this you?").wait_for()
        page.clock.fast_forward(12000)
        w.expect("idle notification clears", w.banner("Was this you?").count(), 0)
        w.tap("View sign-in activity")
        w.see("Waiting for your confirmation")
        activate("Review sign-in")
        activate("No, sign them out")
        w.see("We signed them out")
        w.step("expired banner leaves the sign-in in Activity")
        w.tap("Login app")
        w.tap_label("Account and settings")
        w.tap("Start over")
        w.tap("Activity")
        w.expect("starting over clears sign-ins", w.held("Open IRS"), False)
        w.step("sessions cleared on reset")


def alternative_result(w: Wallet, name, button):
    w.see(name)
    w.tap(button)
    w.see("Identity verified")
    w.see("Returning you to the IRS")
    w.step(f"{name} · {button}", 350)
    open_wallet(w, name)


def prove_casey(w: Wallet):
    sign_in(w)
    w.see("Your passport has your current name")
    w.expect("no Utah license for Casey", w.held("Use Utah digital identity"), False)
    w.expect("Casey is unverified", w.order(), [])
    w.step("passport first in North Carolina", 700)
    w.tap("Use passport chip")
    w.see("Keep your passport still")
    alternative_result(w, "Casey Morgan", "Read passport chip")


def alternatives(w: Wallet):
    page = w.page
    page.set_viewport_size({"width": 390, "height": 664})
    page.goto(w.url + "?start=first")
    sign_in(w)
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    w.tap("Other ways to verify")
    w.tap("Where mobile IDs are available")
    w.see("52.3%")
    states = ("Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "Georgia",
              "Hawaii", "Illinois", "Iowa", "Kentucky", "Louisiana", "Maryland", "Mississippi", "Montana", "New Mexico",
              "New York", "North Dakota", "Ohio", "Oklahoma", "Utah", "Virginia", "West Virginia")
    programs = page.get_by_role("region", name="Mobile IDs by state")
    for state in states:
        expect(programs.get_by_text(state, exact=True)).to_be_in_viewport(ratio=1)
    w.expect("plans do not count as issuance", programs.get_by_text("North Carolina", exact=True).count(), 0)
    page.keyboard.press("Tab")
    page.keyboard.press("Tab")
    w.expect("state list reachable by keyboard", page.evaluate("document.activeElement.ariaLabel"), "State programs and population")
    page.keyboard.press("End")
    w.in_view("July 2025 Census")
    w.see("January 1, 2027")
    w.step("mobile ID states and their limits")
    w.tap("Done")
    w.see("Other ways to verify")
    w.tap("State ID card")
    w.tap("Use state ID")
    w.tap_label("Close")
    page.wait_for_timeout(1700)
    w.expect("canceled alternative stays unverified", w.order(), [])
    w.tap_label("Close")
    w.see("Use passport chip")
    for start, name in [("utah", "Jordan Rivera"), ("casey", "Casey Morgan")]:
        for title, button, context in [
            ("Passport chip", "Read passport chip", "chip check"),
            ("State ID card", "Use state ID", "current photo ID"),
            ("At a Post Office", "Check visit result", "enrollment barcode"),
            ("Without an SSN", "Request agency review", "ITIN"),
        ]:
            page.goto(w.url + "?start=" + start)
            sign_in(w)
            w.tap("Other ways to verify")
            w.step(name + " · choices")
            w.tap(title)
            w.see(context)
            w.in_view(button)
            w.expect("no real scan", page.locator('video, input[type="file"]').count(), 0)
            alternative_result(w, name, button)
            w.tap("Activity")
            activity = page.get_by_role("tabpanel", name="Activity")
            expect(activity.get_by_text("Identity verified", exact=True)).to_have_count(1)
            expect(activity.get_by_text(title, exact=True)).to_have_count(1)
            w.home()
            if title == "Without an SSN":
                w.person()
                w.see("Confirmed in agency review")
                w.expect("no SSN match implied", page.get_by_text("Matches Social Security").count(), 0)
                w.tap_label("Back")
                w.step("agency confirmation without SSN")


def at_checkpoint(w: Wallet, name, born):
    page = w.page
    w.open("TSA checkpoint")
    w.in_view("Share a verified identity")
    w.in_view("Always carry an acceptable physical ID.")
    w.expect("QR starts selected", page.get_by_role("radio", name="QR code", checked=True).count(), 1)
    w.step("review checkpoint disclosure", 500)
    for method in ["QR", "Tap"]:
        if method == "Tap":
            w.tap("Tap")
            w.in_view("Hold the top of your phone")
            w.tap("Tap to share")
            w.see("move your phone away")
            w.expect("tap has no QR", w.held("QR code."), False)
        else:
            w.tap("Show QR code")
            w.see("Tap to renew.")
            w.tap_label("QR code.")
        w.see("Name, birth date and photo only")
        w.step(f"{method} at the checkpoint", 600)
        w.tap("See the officer’s reader")
        reader = page.get_by_role("region", name="Officer’s reader")
        w.see("Identity confirmed")
        expect(reader.get_by_role("img", name=name.split()[0] + "’s portrait")).to_have_count(1)
        w.see("Login.gov attestation")
        w.in_view("This reader keeps no data or photo")
        for value in (name, born):
            expect(reader.get_by_text(value, exact=True)).to_be_visible()
            w.expect("no identity in the reader URL", value in page.url, False)
        for omitted in ("084723651", "Flintleaf Ln", "Whitfield", "1036847259", "Foxmere Rd"):
            w.expect(f"withheld {omitted}", reader.get_by_text(omitted).count(), 0)
        w.step(f"officer checks {method}", 700)
        page.evaluate("() => { const now = Date.now; Date.now = () => now() + 61000; }")
        w.see("Check expired")
        for value in ("Identity confirmed", name, born):
            w.expect("expired reader hides details", reader.get_by_text(value).count(), 0)
        w.expect("no retained portrait", reader.get_by_role("img").count(), 0)
        w.tap("Done")
        w.expect("reader Done returns to checkpoint", w.at("/checkpoint"), True)
    w.tap_label("Back")
    w.expect("checkpoint returns to Show", w.at("/show"), True)
    w.tap("Activity")
    for method in ["QR", "Tap"]:
        expect(page.get_by_text(f"{method} · one check, today", exact=True)).to_have_count(1)
    w.expect("two presentations in personal history", page.get_by_role("tabpanel", name="Activity").get_by_text("TSA checkpoint", exact=True).count(), 2)
    w.expect("no ongoing checkpoint access", w.held("End sharing with TSA checkpoint"), False)
    w.step("no retained checkpoint access")
    w.home()


def checkpoint(w: Wallet):
    prove_utah(w, 664)
    at_checkpoint(w, "Jordan Rivera", "04/12/1988")
    w.page.goto(w.url + "?start=casey")
    prove_casey(w)
    at_checkpoint(w, "Casey Morgan", "09/03/1996")


def border(w: Wallet):
    page = w.page
    for casey, name, code, city, purchase in [
        (False, "Jordan Rivera", "SLC", "Salt Lake City", "One book for $18"),
        (True, "Casey Morgan", "CLT", "Charlotte", "One scarf for $32"),
    ]:
        if casey:
            page.goto(w.url + "?start=casey")
            prove_casey(w)
        else:
            prove_utah(w, 664)
        w.open("Coming home")
        w.see("Mobile Passport Control")
        w.in_view("before you land")
        w.in_view("Bring your physical passport")
        w.see(name)
        w.see(city)
        w.see(purchase)
        w.expect("no approval before match", w.held("Send declaration"), False)
        w.step(f"{code} sample declaration", 500)
        w.tap("Compare photos")
        w.see("Send declaration")
        w.tap_label("Close")
        w.expect("unfinished arrival returns to Show", w.at("/show"), True)
        w.tap("Activity")
        w.expect("no receipt on close", page.get_by_text("Mobile Passport Control · one arrival, today").count(), 0)
        w.home()
        w.card("passport")
        w.tap("Coming home")
        w.tap("Compare photos")
        w.see("Your photos match")
        w.expect("no live photo", page.locator('video, input[type="file"]').count(), 0)
        w.see("Passport photo")
        w.see("Selfie")
        w.see(f"One arrival · {code}")
        w.in_view("Name, birth date, nationality, number and expiry")
        w.in_view(purchase)
        w.in_view("Check your purchases before you send")
        w.expect("no travel information in the URL", page.url.endswith("/arrival"), True)
        w.step(f"{code} review and photo match", 450)
        w.tap("Send declaration")
        w.see("At the airport")
        w.in_view("Have your passport ready")
        w.in_view("Take a confirmation photo")
        w.in_view("Keep your passport with you")
        w.in_view("The officer makes the final decision")
        w.step(f"{code} passport still required", 450)
        w.tap("Done")
        w.expect("arrival returns to its passport", w.at("/passport"), True)
        follow_up = "At the airport" if casey else "View arrival instructions"
        w.in_view(follow_up, one_line=True)
        w.tap(follow_up)
        w.see("Have your passport ready")
        w.expect("no second declaration from the passport", w.held("Send declaration"), False)
        w.tap("Done")
        w.tap_label("Back")
        w.open("Coming home")
        w.see("At the airport")
        w.expect("no resubmission", w.held("Send declaration"), False)
        w.tap("Done")
        w.tap("Activity")
        log = page.get_by_role("tabpanel", name="Activity")
        expect(log.get_by_text("Mobile Passport Control · one arrival, today", exact=True)).to_have_count(1)
        expect(log.get_by_text("Passport details, photo, arrival and declaration", exact=True)).to_have_count(1)
        w.expect("no purchase kept in Activity", log.get_by_text(purchase).count(), 0)
        w.expect("no ongoing access", w.held("End sharing with U.S. Customs and Border Protection"), False)
        w.step(f"{code} one arrival in Activity")
        w.home()
        w.tap_label("Account and settings")
        w.tap("Start over")
        w.open("Coming home")
        w.see("Compare photos")
        w.step(f"{code} reset clears the arrival")


def shapes(w: Wallet):
    page = w.page
    id_card = 53.98 / 85.60
    native = 148 / 350
    forms = {"license": id_card, "passport": 88 / 125, "ssn": 2.1875 / 3.5625, "veteran": id_card,
             "employee": id_card, "cac": id_card, "parks": 2.125 / 3.375}

    def check(name, location="face"):
        ratio = forms.get(name, native)
        face = w.visible(page.get_by_test_id(f"{location}-{name}"))
        expect(face).to_be_visible()
        a, b, top, bottom, overflow = face.evaluate("""node => {
          const style = getComputedStyle(node)
          const box = node.getBoundingClientRect()
          const text = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
          const overflow = []
          while (text.nextNode()) {
            const range = document.createRange()
            range.selectNodeContents(text.currentNode)
            const rect = range.getBoundingClientRect()
            if (range.getClientRects().length > 1 || rect.width && (rect.left < box.left - 1 || rect.right > box.right + 1 ||
                 rect.top < box.top - 1 || rect.bottom > box.bottom + 1)) overflow.push(text.currentNode.data)
          }
          return [style.width, style.height, style.borderTopLeftRadius, style.borderBottomRightRadius]
            .map(parseFloat).concat([overflow])
        }""")
        where = f"{location} {name} at {page.viewport_size['height']}"
        if location != "tile":
            w.expect(f"{where} spans the content width ({a})", abs(a - 350) < 0.5, True)
        fits = b <= a * ratio + 0.5 if location == "face" else abs(b - a * ratio) < 0.5
        w.expect(f"{where} height ({a} × {b})", fits, True)
        w.expect(f"{where} corner", abs(bottom - min(a, b / native) * 16 / 350) < 0.1, True)
        w.expect(f"{where} top corners", top, bottom)
        w.expect(f"{where} clipped text", overflow, [])
        if location == "face":
            expect(face).to_be_in_viewport(ratio=1)
        return face.inner_text()

    def both(name, location="face"):
        for h in (844, 664):
            page.set_viewport_size({"width": 390, "height": h})
            page.wait_for_timeout(100)
            check(name, location)
            if name == "passport" and location == "face" and w.at("/passport"):
                w.in_view("Coming home", one_line=True)
                if w.held("Airline check-in"):
                    w.in_view("Airline check-in", one_line=True)

    def pocket():
        for h in (844, 664):
            page.set_viewport_size({"width": 390, "height": h})
            page.wait_for_timeout(150)
            for app, button in (("login", "Sign in to the IRS"), ("america", "Add a credential or relationship")):
                w.app(app)
                if app == "login":
                    check("person")
                order = w.order()
                for name in order:
                    check(name, "pocket")
                if len(order) > 1:
                    w.check_strips(44)
                w.in_view(button)

    def copy(name):
        w.tap_label("Add to your phone’s wallet")
        both(name)
        w.in_view("Samsung Wallet")
        w.in_view("Manage copies in Activity.")
        w.tap("Done")

    def documents(casey):
        pocket()
        w.person()
        both("person")
        copy("person")
        w.tap_label("Back")
        ids = w.order()
        w.app("america")
        for name in ids + w.order():
            w.card(name)
            both("payee" if name == "refund" else name)
            if name == "passport":
                partial = check(name)
                number = "A09583412" if casey else "A06853247"
                expires = "10 SEP 2035" if casey else "14 MAR 2033"
                born = "03 SEP 1996" if casey else "12 APR 1988"
                for field in [number, expires, born]:
                    w.expect("only citizenship and photo", field in partial, False)
                w.tap("Identity")
                identity = check(name)
                w.expect("passport birth date", born in identity, True)
                for field in [number, expires]:
                    w.expect("no document details in identity view", field in identity, False)
                w.tap("Whole page")
                both(name)
                full = check(name)
                for field in [number, expires, born, "Date of expiration"]:
                    w.expect("passport details on whole page", field in full, True)
                w.tap("Show a code")
                w.tap("See what they see")
                both(name, "tile")
                w.tap("Done")
            if name == "license":
                w.tap("Whole card")
                both(name)
                w.in_view("642 Foxmere Rd, Cary, NC 27513" if casey else "419 Flintleaf Ln, Provo, UT 84604")
            if name == "employee":
                w.in_view("Your name")
                w.tap_label("Show my agency")
                w.tap("Show a code")
                w.tap("See what they see")
                w.see("Verified by a federal agency")
                w.expect("no issuer icon with agency hidden", page.get_by_test_id("tile-employee").count(), 0)
                w.tap("Done")
            if name == "family":
                for kid, key in (("Social Security card", "ssn"), ("Trump Account", "account")):
                    check(key, "tile")
                    w.tap_label(f"Sam Rivera, {kid}")
                    both(key)
                    w.tap("Done")
            if name == "cac":
                w.tap("Share your traveler number")
                both("traveler")
                expect(page.get_by_text("This booking", exact=True).last).to_be_in_viewport(ratio=1)
                w.in_view("DoD supplies the number")
                w.tap_label("Close")
            if name not in ("family", "refund"):
                copy(name)
            w.tap_label("Back")
        w.app("america")
        w.tap("Add a credential or relationship")
        w.tap("A card from an agency")
        w.tap("Add the pass")
        both("parks")
        w.in_view("The gate sees a valid pass")
        copy("parks")
        w.tap_label("Back")
        pocket()
        w.tap("Add a credential or relationship")
        w.tap("Someone to act for you")
        w.tap("90 days")
        w.tap("Ask Riley to accept" if casey else "Ask Alex to accept")
        w.see("What happens next")
        both("delegate")
        w.tap("Done")
        pocket()
        w.step("document sizes after IRS sign-in")

    page.emulate_media(reduced_motion="reduce")
    try:
        prove_utah(w, height=664)
        documents(False)
        page.goto(w.url + "?start=casey")
        prove_casey(w)
        documents(True)
    finally:
        page.emulate_media(reduced_motion="no-preference")


def preview(w: Wallet):
    """Each app also runs on its own, as one page whose files come from somewhere else."""
    page = w.page
    root = w.url.split("/gsa/")[0] + "/?start=home"
    for app, sees in (("login", "Sign in to the IRS"), ("america", "Forms and requests"), ("irs", "Sign in to your account")):
        folder = Path(BUILD) / app
        bundle, = (folder / "_expo/static/js/web").glob("entry-*.js")
        with serve() as assets:
            index = (folder / "index.html").read_text().split('<script src="./_expo/')[0] + "</body></html>"
            index = index.replace("<head>", f'<head><base href="{assets}{app}/index.html">')
            page.route(root, lambda route: route.fulfill(content_type="text/html", body=index))
            page.route(assets + "**", lambda route: route.fulfill(response=route.fetch(), headers={"Access-Control-Allow-Origin": "*"}))
            try:
                page.goto(root)
                page.add_script_tag(content=bundle.read_text())
                w.see(sees)
                page.evaluate("document.fonts.ready.then(() => null)")
                w.expect("preview stays at its original link", page.url, root)
                w.step(f"{app} on its own with separate assets", 700)
            finally:
                page.unroute(root)
                page.unroute(assets + "**")


REVIEW_ALERT = "America now Utah DWS: A review is due soon"


def open_review(w: Wallet, start, height=844):
    page = w.page
    page.set_viewport_size({"width": 390, "height": height})
    page.goto(w.url + "?start=" + start)
    w.landed()
    page.evaluate("document.fonts.ready")
    # The cards arrive again as the opening screen leaves, so they are read once it has gone.
    page.get_by_text("Hold to choose a person").wait_for(state="detached")
    w.expect("America opens with Jordan’s cards", w.order(), ["family", "refund"])
    w.see("Utah DWS: A review is due soon")
    w.step("Login.gov review notification", 600)
    w.tap_label(REVIEW_ALERT, wait=400)
    w.see("Utah Medicaid review")
    w.expect("the notification opens the request", w.at("/renewal"), True)
    w.expect("the notification is gone", w.held(REVIEW_ALERT), False)


def review_facts(w: Wallet, people="4 people", names="You, Alex, Sam and Mia"):
    for fact in (
        "Utah decides your children’s coverage. With your approval, Login.gov sends DWS the federal records it needs. Utah already has the rest.",
        "Jordan Rivera", "Signed in with your Utah digital identity", people, names, "From your Family card and your 2025 tax return",
        "68 Elkstone Dr, Ogden, UT 84403", "From your Verified person card · confirmed by mail", "$1,574 every two weeks",
        "Internal Revenue Service, Ogden · about $3,410 a month", "From the IRS · Utah already has its own wage records",
        "None on file for your children", "One time", "December 31",
    ):
        w.see(fact)
    for label in ("Renew another way", "Decline"):
        w.in_view(label, one_line=True)


def review_answers(w: Wallet, answers):
    page = w.page
    w.see("Asking the agencies")
    for title in ("IRS", "Utah wage records", "Utah Medicaid"):
        w.see(title)
    for i, answer in enumerate(answers[:-1]):
        w.visible(page.get_by_text(answer, exact=True)).first.wait_for()
        following = answers[i + 1]
        if following not in answers[: i + 1]:
            w.expect(f"{answer} before {following}", w.visible(page.get_by_text(following, exact=True)).count(), 0)
    w.see(answers[-1])
    w.see("See your coverage")


def review_log(w: Wallet, shared, declined=0, snap=0):
    page = w.page
    w.tap("Activity")
    w.see("Past")
    log = page.locator("#panel-Activity")
    entries = log.get_by_text("Utah Medicaid review", exact=True).count()
    w.expect("review entries in Activity", entries, (1 if shared else 0) + declined)
    w.expect("the shared facts are listed once", log.get_by_text(shared, exact=True).count() if shared else 0, 1 if shared else 0)
    w.expect("SNAP entries in Activity", log.get_by_text("Utah SNAP review", exact=True).count(), snap)
    w.expect("a one-time share cannot be ended", w.held("End sharing with Utah Medicaid review"), False)
    if shared:
        w.see("DWS, IRS · one time, today")


def review_approve(w: Wallet):
    page = w.page
    open_review(w, "renewal")
    review_facts(w)
    w.expect("nothing to type", page.locator("input, textarea").count(), 0)
    w.step("Jordan reads the Medicaid review", 700)
    page.set_viewport_size({"width": 390, "height": 664})
    for label in ("Approve and renew", "Renew another way", "Decline"):
        w.in_view(label, one_line=True)
    w.step("Medicaid review on a short screen", 500)
    page.set_viewport_size({"width": 390, "height": 844})
    w.tap_label("Close")
    w.expect("closing leaves the review open", w.at(""), True)
    w.expect("no coverage card yet", w.held(CARDS["medicaid"]), False)
    w.section("Benefits", 500)
    w.see("Due December 31, 2026. Review and approve.")
    w.tap("Utah Medicaid review")
    w.tap("Approve and renew", wait=50)
    review_answers(w, ["Confirmed", "Confirmed", "Renewed"])
    w.see("Review complete")
    w.see("Sam and Mia are covered through December 31, 2027.")
    w.step("the agencies answer DWS", 700)
    w.tap("See your coverage")
    w.see("Shared one time")
    w.expect("the receipt replaces the request", w.at("/medicaid"), True)
    for name in ("Sam Rivera", "Mia Rivera"):
        w.see(name)
    w.expect("each child is renewed", page.get_by_text("Medicaid · through December 31, 2027", exact=True).count(), 2)
    w.expect("each child shows Renewed", page.get_by_text("Renewed", exact=True).count(), 2)
    for line in ("Your wallet to DWS", "IRS to DWS", "Utah wage records to DWS", "This share happened once, today."):
        w.see(line)
    w.see("For Sam and Mia · case •••• 8317")
    w.step("Medicaid renewed", 1500)
    w.tap("Use this for SNAP too")
    w.see("Utah SNAP review")
    w.see("so you don’t prove them twice")
    w.see("January 31")
    w.expect("the SNAP request reuses verified facts", page.get_by_text("Verified today", exact=True).count(), 2)
    w.step("SNAP asks to reuse the facts", 600)
    w.tap("Approve for SNAP", wait=50)
    w.see("Reused")
    w.see("Complete")
    w.see("SNAP continues through July 31, 2027.")
    w.step("SNAP review complete", 700)
    w.tap("Done", wait=600)
    w.expect("SNAP returns to the coverage card", w.at("/medicaid"), True)
    w.see("Complete · through July 31, 2027")
    w.expect("SNAP is not offered twice", w.held("Use this for SNAP too"), False)
    w.tap("Done", wait=900)
    w.home()
    w.expect("the coverage card is last in the pocket", w.order(), ["family", "refund", "medicaid"])
    w.expect("the card says renewed", w.held("Utah Medicaid, DWS · Renewed"), True)
    w.step("coverage card in the wallet", 1800)
    page.set_viewport_size({"width": 390, "height": 664})
    page.wait_for_timeout(500)
    w.check_strips(40)
    w.card("medicaid")
    w.see("Covered")
    w.in_view("Sam Rivera")
    w.tap_label("Back")
    page.set_viewport_size({"width": 390, "height": 844})
    review_log(w, "Identity, household, address, income, other coverage", snap=1)
    w.step("the review in Activity", 500)
    w.section("Benefits", 500)
    w.see("Renewed through December 31, 2027.")
    w.expect("no review left to answer", w.held("Utah Medicaid review."), False)
    w.expect("nothing waiting on the Benefits tab", page.get_by_test_id("waiting").count(), 0)
    w.home()
    w.tap_label("Account and settings")
    w.tap("Start over")
    w.landed()
    w.see("Utah DWS: A review is due soon")
    w.expect("starting over removes the coverage card", w.order(), ["family", "refund"])
    w.tap_label("Dismiss notification")
    w.expect("a dismissed notification leaves", w.held(REVIEW_ALERT), False)
    w.expect("the review waits on the Benefits tab", page.get_by_test_id("waiting").count(), 1)
    review_log(w, None)
    w.section("Benefits", 500)
    w.see("Due December 31, 2026. Review and approve.")
    w.step("starting over restores the review", 500)
    w.home()


def review_correct(w: Wallet):
    page = w.page
    open_review(w, "renewal")
    w.tap_label("Add a child to your household")
    w.expect("the household opens Family", w.at("/family"), True)
    w.tap("Add a child")
    w.tap("Agree and check records")
    w.tap("Add Leo to Family")
    w.tap("Done", wait=600)
    w.tap_label("Back", wait=600)
    w.expect("Family returns to the review", w.at("/renewal"), True)
    review_facts(w, "5 people", "You, Alex, Sam, Mia and Leo")
    w.step("the household follows the Family card", 500)
    w.tap_label("This changed, income")
    w.see("What changed?")
    w.see("There is nothing to type.")
    w.expect("no change picked for you", page.get_by_role("radio", checked=True).count(), 0)
    expect(page.get_by_role("button", name="Add to my review")).to_be_disabled()
    page.get_by_role("button", name="Add to my review").click(force=True)
    w.expect("a change is needed first", w.at("/renewal-change"), True)
    w.tap("I lost my job")
    w.tap("My hours changed")
    w.expect("one change chosen", page.get_by_role("radio", checked=True).count(), 1)
    w.see("DWS will ask for: your most recent pay stub")
    w.see("Your children stay covered through January 31, 2027 while DWS checks it.")
    w.step("Jordan says hours changed", 500)
    page.set_viewport_size({"width": 390, "height": 664})
    w.in_view("Add to my review")
    w.in_view("My hours changed")
    page.set_viewport_size({"width": 390, "height": 844})
    w.tap("Add to my review", wait=600)
    w.expect("the change returns to the review", w.at("/renewal"), True)
    w.see("You said: your hours changed")
    w.see("DWS will ask one follow-up. Coverage continues.")
    w.tap_label("Edit your income change")
    w.tap("Nothing changed", wait=600)
    w.expect("a change can be taken back", w.held("You said: your hours changed"), False)
    w.see("Approve and renew")
    w.tap_label("This changed, income")
    w.tap("My hours changed")
    w.tap("Add to my review", wait=600)
    w.step("the review carries the change", 500)
    w.tap("Approve and send", wait=50)
    review_answers(w, ["Confirmed", "Confirmed", "Follow-up"])
    w.see("DWS needs one thing")
    w.see("Sam, Mia and Leo stay covered through January 31, 2027 while DWS checks.")
    w.expect("no renewal is claimed yet", page.get_by_text("Review complete", exact=True).count(), 0)
    w.step("DWS asks one follow-up", 700)
    w.tap("See your coverage")
    w.see("Your most recent pay stub")
    w.see("Due January 15, 2027")
    w.expect("all three children stay covered", page.get_by_text("Medicaid · through January 31, 2027", exact=True).count(), 3)
    w.expect("coverage is not called renewed", page.get_by_text("Renewed", exact=True).count(), 0)
    w.expect("SNAP waits for the review", w.held("Use this for SNAP too"), False)
    w.see("In review")
    w.step("coverage continues during the follow-up", 1500)
    w.tap("How to send it")
    for line in ("Ways to send it to DWS", "Send what DWS asked for by January 15, 2027.", "jobs.utah.gov/mycase", "1-866-435-7414 or 801-526-0950", "PO Box 143245", "Any DWS Employment Center", "If you need help or more time, call DWS before the due date."):
        w.see(line)
    w.step("how to send the follow-up", 500)
    w.tap("Done", wait=600)
    w.expect("the ways return to the card", w.at("/medicaid"), True)
    w.tap("Done", wait=900)
    w.expect("the card says in review", w.held("Utah Medicaid, DWS · In review"), True)
    review_log(w, "Identity, household, address, income, other coverage, the change you reported")
    w.section("Benefits", 500)
    w.see("DWS needs one thing by January 15, 2027.")
    w.tap("Utah Medicaid")
    w.expect("Benefits opens the coverage card", w.at("/medicaid"), True)
    w.tap("Done", wait=600)
    w.home()


def review_mismatch(w: Wallet):
    page = w.page
    open_review(w, "mismatch")
    w.see("Utah wage records also list Snowbasin Resort: $2,180 paid July to September")
    w.see("Two wage records differ. DWS may ask one thing.")
    w.step("two wage records differ", 600)
    page.set_viewport_size({"width": 390, "height": 664})
    for label in ("Approve and renew", "Renew another way", "Decline"):
        w.in_view(label, one_line=True)
    page.set_viewport_size({"width": 390, "height": 844})
    w.tap("Approve and renew", wait=50)
    review_answers(w, ["Confirmed", "Differs", "Follow-up"])
    w.see("DWS needs one thing")
    w.see("Sam and Mia stay covered through January 31, 2027 while DWS checks.")
    w.step("the mismatch leads to one question", 700)
    w.tap("See your coverage")
    w.see("Your last pay stub from Snowbasin Resort, or the date that job ended")
    w.see("Due January 15, 2027")
    w.expect("both children stay covered", page.get_by_text("Medicaid · through January 31, 2027", exact=True).count(), 2)
    w.expect("nobody is terminated", page.get_by_text("Renewed", exact=True).count() + page.get_by_text("Ended", exact=True).count(), 0)
    w.see("How to send it")
    w.step("coverage continues during the check", 1500)
    page.set_viewport_size({"width": 390, "height": 664})
    w.in_view("Your last pay stub from Snowbasin Resort, or the date that job ended")
    w.in_view("How to send it")
    page.set_viewport_size({"width": 390, "height": 844})
    w.tap("Done", wait=900)
    w.expect("the card says in review", w.held("Utah Medicaid, DWS · In review"), True)
    review_log(w, "Identity, household, address, income, other coverage")
    w.home()
    w.tap_label("Account and settings")
    w.tap("Start over")
    w.landed()
    w.tap_label(REVIEW_ALERT, wait=400)
    w.see("Utah wage records also list Snowbasin Resort: $2,180 paid July to September")
    w.tap_label("Close")
    w.start()
    page.wait_for_timeout(2600)
    w.expect("the plain verified start has no notification", w.held(REVIEW_ALERT), False)
    w.expect("the review still waits on the Benefits tab", page.get_by_test_id("waiting").count(), 1)
    w.tap_label("Account and settings")
    w.tap("Start with a wage mismatch")
    w.landed()
    w.tap_label(REVIEW_ALERT, wait=400)
    w.see("Utah wage records also list Snowbasin Resort: $2,180 paid July to September")
    w.tap_label("Close")
    w.tap_label("Account and settings")
    w.tap("Start with matching wage records")
    w.tap_label(REVIEW_ALERT, wait=400)
    w.expect("matching records are back", w.held("Utah wage records also list"), False)
    w.see("From the IRS · Utah already has its own wage records")
    w.tap_label("Close")


def review_decline(w: Wallet):
    page = w.page
    open_review(w, "renewal", 664)
    w.tap("Decline")
    w.see("Nothing was shared")
    w.expect("declining shows what happens next", w.at("/renewal-declined"), True)
    for line in (
        "Using the America app is optional. Declining does not affect your coverage.",
        "We did not receive anything from Login.gov or the IRS. Your regular review still applies.",
        "This month, DWS will try to complete your review with the records it already has.",
        "If DWS can’t, it will mail you a review form. Return it by December 31, 2026.",
        "it will send you a Review Complete Notice.",
    ):
        w.see(line)
    w.step("Jordan declines", 600)
    page.set_viewport_size({"width": 390, "height": 844})
    w.in_view("See other ways to complete your review")
    w.tap("See other ways to complete your review")
    w.see("Using the America app is optional. If you don’t use it, your coverage is not affected.")
    w.see("1-866-435-7414 or 801-526-0950")
    w.tap("Done", wait=700)
    w.expect("Done returns to the wallet", w.at(""), True)
    w.expect("declining adds no coverage card", w.held(CARDS["medicaid"]), False)
    review_log(w, None, declined=1)
    w.expect("the decline shares nothing", page.locator("#panel-Activity").get_by_text("Nothing shared", exact=True).count(), 1)
    w.step("the decline in Activity", 500)
    w.section("Benefits", 500)
    w.see("Declined. Due December 31, 2026.")
    w.tap("Utah Medicaid review")
    w.see("You declined earlier. You can still approve.")
    w.expect("no second decline", page.get_by_role("button", name="Decline").count(), 0)
    w.in_view("Renew another way", one_line=True)
    w.step("the declined review stays open", 500)
    w.tap("Approve and renew", wait=50)
    review_answers(w, ["Confirmed", "Confirmed", "Renewed"])
    w.tap("See your coverage")
    w.see("Shared one time")
    w.tap("Done", wait=900)
    review_log(w, "Identity, household, address, income, other coverage", declined=1)
    w.home()


def review_another_way(w: Wallet):
    page = w.page
    for height in (844, 664):
        open_review(w, "renewal", height)
        w.in_view("Renew another way", one_line=True)
        w.tap("Renew another way")
        w.expect("another way opens the DWS page", w.at("/renewal-ways"), True)
        for line in (
            "Other ways to complete your review",
            "Using the America app is optional. If you don’t use it, your coverage is not affected.",
            "Your review is due December 31, 2026. Choose the way that works for you.",
            "jobs.utah.gov/mycase", "1-866-435-7414 or 801-526-0950", "Monday – Friday, 8 am – 5 pm", "Imaging Operations", "PO Box 143245",
            "Salt Lake City, UT 84114-3245", "1-877-313-4717 or 801-526-9500", "Any DWS Employment Center",
        ):
            w.see(line)
        w.expect("the DWS page asks for nothing", page.locator("input, textarea").count(), 0)
        w.step(f"other ways to renew at {height}", 600)
        w.key_button("Done") if height == 664 else w.tap("Done", wait=600)
        page.wait_for_timeout(500)
        w.expect("Done returns to the review", w.at("/renewal"), True)
        w.see("Approve and renew")
        w.tap_label("Close")
        w.expect("no coverage card", w.held(CARDS["medicaid"]), False)
        review_log(w, None)
        w.expect("nothing was shared or declined", page.get_by_text("Nothing shared", exact=True).count(), 0)
        w.section("Benefits", 500)
        w.see("Due December 31, 2026. Review and approve.")
        w.home()


def review_other_people(w: Wallet):
    page = w.page
    w.start()
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.expect("Casey has no review to start", w.held("Start with a wage mismatch"), False)
    w.tap_label("Close")
    w.see("Casey Morgan")
    page.wait_for_timeout(2600)
    w.expect("no notification for Casey", w.held(REVIEW_ALERT), False)
    w.expect("nothing waits on Casey’s Benefits tab", page.get_by_test_id("waiting").count(), 0)
    w.expect("Casey’s cards", w.order(), ["refund"])
    w.section("Benefits")
    w.expect("no Utah review for Casey", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.step("Casey has no review due", 500)
    w.tap("Activity")
    w.expect("no review in Casey’s Activity", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.home()
    w.tap_label("Account and settings")
    w.tap("Start over")
    w.landed()
    w.section("Benefits")
    w.expect("still no review for Casey", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.home()
    page.goto(w.url + "?start=renewal")
    w.see("Utah DWS: A review is due soon")
    w.tap_label("Dismiss notification")
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    page.wait_for_timeout(2600)
    w.expect("switching to Casey brings no notification", w.held(REVIEW_ALERT), False)
    w.section("Benefits")
    w.expect("still no review for Casey", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.home()
    w.tap_label("Account and settings")
    w.tap("Jordan Rivera")
    w.tap_label("Close")
    w.see("Utah DWS: A review is due soon")
    w.step("the review returns with Jordan", 500)
    prove_utah(w)
    page.wait_for_timeout(2600)
    w.expect("no notification after the IRS sign-in", w.held(REVIEW_ALERT), False)
    w.section("Benefits", 500)
    w.see("Due December 31, 2026. Review and approve.")
    w.tap("Utah Medicaid review")
    review_facts(w)
    w.tap_label("Close")
    w.home()


def renewal(w: Wallet):
    review_approve(w)
    review_correct(w)
    review_mismatch(w)
    review_decline(w)
    review_another_way(w)
    review_other_people(w)


def tow(w: Wallet):
    page = w.page
    for height in (844, 664):
        w.start(height)
        w.open("Prove you’re married")
        w.see("Signed by the Utah County Clerk")
        w.see("Only the clerk can correct or withdraw it.")
        w.step("marriage record", 900)
        w.tap("Spouse")
        w.see("They see both names and your photo.")
        w.step("the spouse is named", 300)
        w.tap("Whole record")
        w.see("June 14, 2014 · Provo, Utah County")
        w.step("the whole marriage record", 300)
        w.tap("Married")
        w.tap("Cinderwash Tow Yard")
        w.see("Asks if you’re married to the registered owner")
        w.see("Or bring the certificate, or the owner comes in.")
        w.in_view("Show a code")
        w.in_view("Decline")
        w.step("the tow yard asks one thing", 700)
        w.tap("Show a code")
        w.see("Both names, photo only")
        w.step("a code for the yard", 500)
        w.tap("See what they see")
        w.see("Married to Alex Rivera confirmed")
        w.see("Verified by Utah County Clerk")
        w.see("The reader checked the signature without contacting the Utah County Clerk.")
        w.expect("the wedding date stays in the wallet", page.get_by_text("June 14").count(), 0)
        w.step("the yard’s reader", 700)
        w.tap("Done")
        w.expect("Done returns to the request", w.at("/tow"), True)
        w.see("Shown. It’s logged in Activity.")
        w.step("the request after showing", 400)
        w.tap("Done")
        w.expect("the request closes to the record", w.at("/marriage"), True)
        w.tap_label("Back")
        w.tap("Activity")
        w.see("Cinderwash Tow Yard")
        w.see("Married to Alex Rivera · Both names, photo")
        w.step("the showing in Activity", 500)
    page.goto(w.url + "?start=tow")
    w.see("Asks if you’re married to the registered owner")
    w.step("the tow start address", 900)
    w.tap_label("Close")
    w.landed()
    w.start()
    w.card("family")
    w.tap("Married to Alex Rivera")
    w.expect("Family opens the record", w.at("/marriage"), True)
    w.tap("Cinderwash Tow Yard")
    w.tap("Decline")
    w.expect("Decline returns to the record", w.at("/marriage"), True)
    w.tap_label("Back")
    w.tap_label("Back")
    w.tap("Activity")
    w.see("Proof of marriage")
    w.see("Nothing shared · today")
    w.step("the declined request in Activity", 500)
    w.start()
    page.evaluate("SubtleCrypto.prototype.verify = async () => false")
    w.open("Prove you’re married")
    w.tap("Show a code")
    w.tap("See what they see")
    w.see("Signature didn’t pass")
    w.expect("a failed signature confirms nothing", page.get_by_text("Married confirmed").count(), 0)
    w.step("a failed clerk signature", 400)
    w.tap("Done")
def income(w: Wallet):
    page = w.page
    wallet = "http://127.0.0.1:4173"
    issuer = "http://127.0.0.1:4174"
    entry = wallet + "/?start=income"
    nonces = set()
    offline = False
    presenting = False

    signer = page.context.browser.new_page()
    signer.route(issuer + "/**", lambda route: route.fulfill(content_type="text/html", body="<title>Test</title>"))
    signer.goto(issuer)
    public_key = signer.evaluate("""async () => {
        window.pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify']);
        const { kty, crv, x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
        return { kty, crv, x, y };
    }""")

    def route_wallet(route):
        path = urlsplit(route.request.url).path.lstrip("/") or "index.html"
        asset = (WALLET / path).resolve()
        assert asset.is_relative_to(WALLET)
        route.fulfill(path=asset)

    def route_issuer(route):
        if route.request.url == issuer + "/.well-known/income-demo.json":
            route.fulfill(json={} if offline else public_key, headers={"Access-Control-Allow-Origin": wallet})
        else:
            route.fulfill(content_type="text/html", body="<title>Test issuer</title>")

    def local_only(request):
        w.expect("no network request while presenting", presenting, False)
        if request.url.startswith((wallet, issuer)):
            w.expect("GET only", request.method, "GET")
            w.expect("proof outside HTTP", any(term in request.url for term in ("#", "request=", "nonce=", "proof=", "eyJ")), False)

    def begin(height=844):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(entry)
        w.see("Open IRS app")
        page.evaluate("document.fonts.ready")
        page.get_by_text("Hold to choose a person", exact=True).wait_for(state="hidden")
        page.get_by_role("button", name="Open IRS app", exact=True).click(trial=True)

    def answer(result):
        if result == "expired":
            page.evaluate("""() => {
                const store = Storage.prototype.setItem;
                Storage.prototype.setItem = function(key, value) {
                    if (key === 'walletconcept.income.pending') {
                        const record = JSON.parse(value);
                        record.challenge.iat -= 300;
                        value = JSON.stringify(record);
                    }
                    return store.call(this, key, value);
                };
            }""")
        w.tap("Open IRS app")
        page.wait_for_url(issuer + "/#request=*")
        data = page.evaluate("""() => JSON.parse(atob(location.hash.slice(9).replaceAll('-', '+').replaceAll('_', '/')))""")
        nonce = data["nonce"]
        assert len(nonce) == 43 and nonce not in nonces
        nonces.add(nonce)
        assert data == {
            "v": 1, "requester": "Login.gov app concept", "purpose": "Juniper Pool fee waiver",
            "limit": 55000, "year": 2025, "nonce": nonce, "origin": wallet, "returnTo": entry, "iat": data["iat"],
        }
        if result in ("declined", "unavailable", "back"):
            reply = result + "=" + nonce
        else:
            reply = signer.evaluate("""async ([r, result]) => {
                const encode = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
                const json = value => encode(new TextEncoder().encode(JSON.stringify(value)));
                const head = json({ alg: 'ES256', typ: 'income-proof+jwt', kid: 'irs-income-demo-v1' });
                const body = json({
                    iss: location.origin, aud: r.origin, nonce: result === 'wrong' ? encode(crypto.getRandomValues(new Uint8Array(32))) : r.nonce,
                    purpose: r.purpose, limit: r.limit, year: r.year, agi_under: result !== 'over',
                    filing_status: result === 'joint' ? 'joint' : 'single', iat: r.iat, exp: r.iat + 2592000,
                });
                const input = head + '.' + body;
                const signature = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, pair.privateKey, new TextEncoder().encode(input)));
                if (result === 'tampered') signature[0] ^= 1;
                return 'proof=' + input + '.' + encode(signature);
            }""", [data, result])
        page.evaluate("url => location.replace(url)", entry + "#" + reply)
        page.wait_for_function("() => !location.hash && !window.__incomeReply && !sessionStorage.getItem('walletconcept.income.pending')")
        return reply

    page.route(wallet + "/**", route_wallet)
    page.route(issuer + "/**", route_issuer)
    page.on("request", local_only)
    try:
        for height in (844, 664):
            begin(height)
            w.in_view("Open IRS app")
            w.in_view("Prove it another way")
            w.in_view("30 days")
            w.in_view("stays on this device")
            w.step(f"income request {height}")
            proof = answer("under")
            w.in_view("Checking proof")
            w.expect("the splash leaves the signature check visible", page.get_by_text("Hold to choose a person", exact=True).count(), 0)
            w.see("IRS signature")
            w.step(f"income check {height}", 500)
            w.see("Show to Juniper Pool")
            page.wait_for_timeout(800)
            w.in_view("Saved to wallet")
            w.in_view("Show to Juniper Pool")
            w.in_view("No server gets your proof")
            w.step(f"income saved {height}")
            w.tap("Done", wait=1700)
            w.expect("income added once", w.order().count("income"), 1)
            w.check_strips(44)
            w.step(f"income wallet {height}")
            page.context.set_offline(True)
            presenting = True
            w.drag(CARDS["income"], 0, -360)
            w.see("Show to Juniper Pool")
            w.step(f"income open {height}", 1100)
            w.tap("Show to Juniper Pool")
            w.step(f"income code {height}", 500)
            w.tap_label("QR code. Press for a new one.")
            w.tap("See what they see", wait=600)
            for line in ("Signature confirmed", "Juniper Pool fee waiver", "2025 AGI under $55,000?", "Single", "Expires"):
                w.in_view(line)
            w.step(f"income reader {height}")
            w.tap("In a browser", wait=450)
            w.in_view("Expires")
            w.step(f"income browser {height}")
            w.tap("Done")
            w.tap("Done")
            w.tap("Activity", wait=600)
            w.see("IRS income proof")
            w.see("2025 AGI under $55,000? Yes")
            w.see("Juniper Pool fee waiver")
            w.step(f"income Activity {height}")
            presenting = False
            page.context.set_offline(False)
            w.home()
            w.tap("Add a credential or relationship")
            w.tap("Proof of income")
            answer("declined")
            w.see("Your earlier proof is unchanged")
            w.step(f"income decline {height}", 600)
            w.tap("Done", wait=1100)
            w.expect("decline keeps earlier card", w.order().count("income"), 1)
            w.tap("Activity")
            w.see("Nothing shared")
            w.home()
            w.tap("Add a credential or relationship")
            w.tap("A card from an agency")
            w.see("Add the pass")
            w.tap("Add the pass", wait=700)
            w.tap_label("Back", wait=1800)
            w.check_strips(44)
            w.open("Utah Medicaid review")
            w.tap("Approve and renew")
            w.tap("See your coverage", wait=700)
            w.tap("Done", wait=500)
            w.home(1900)
            w.expect("five cards fit", len(w.order()), 5)
            w.check_strips(44)
            w.step(f"income full pocket {height}")
            w.tap_label("Add a credential or relationship")
            w.tap("Proof of income")
            answer("joint" if height == 664 else "over")
            w.see("both spouses" if height == 664 else "under $55,000? No")
            w.step(f"income replacement {height}", 1300)
            w.tap("Done", wait=1400)
            w.expect("replacement keeps order", w.order()[-3:], ["income", "parks", "medicaid"])

        page.goto(issuer)
        page.evaluate("url => location.replace(url)", entry + "#" + proof)
        w.see("Proof not accepted")
        w.step("income replay", 600)

        for result, message in (
            ("tampered", "Proof not accepted"), ("wrong", "Different request"), ("expired", "Proof not accepted"),
            ("unavailable", "No proof available"), ("declined", "Nothing shared"),
        ):
            begin()
            answer(result)
            w.see(message)
            w.step("income " + result, 600)
            w.tap("Done", wait=1000)
            w.expect("no unverified card", w.held(CARDS["income"]), False)

        begin(664)
        answer("back")
        w.tap("Prove it another way")
        w.see("What to bring")
        w.tap("Review the request")
        offline = True
        w.tap("Open IRS app")
        w.see("IRS app unavailable")
        w.in_view("At the pool desk")
        w.in_view("What to bring")
        w.step("income offline", 700)
        w.tap("Done")
        w.expect("no missing issuer card", w.held(CARDS["income"]), False)
    finally:
        page.context.set_offline(False)
        signer.close()
        page.unroute(wallet + "/**", route_wallet)
        page.unroute(issuer + "/**", route_issuer)
        page.remove_listener("request", local_only)

    with running(wallet_server(0)) as origin:
        response = page.goto(origin + "/?start=verified")
        w.expect("the wallet page stays out of the cache", response.headers.get("cache-control"), "no-store")
        icon = page.request.get(origin + "/favicon.ico")
        w.expect("the offline wallet icon loads", icon.status, 200)
        w.expect("only the icon can be reused offline", icon.headers.get("cache-control"), "private, max-age=3600")
        w.landed()
        w.tap("Activity", wait=500)
        w.expect("activity route", urlsplit(page.url).path, "/activity")
        page.reload()
        w.see("Open IRS app")
        w.step("income fresh request", 500)


def notices(w: Wallet):
    page = w.page
    alert = "America now IRS: An update about your refund"

    def switch(label):
        return w.visible(page.get_by_role("switch", name=label, exact=True))

    for height in (844, 664):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?start=notices")
        w.see("Every agency reaches you here.")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")
        w.expect("the start lands on the inbox", w.at("/notifications"), True)
        w.see("A review is due soon")
        w.see("An update on your application")
        w.expect("nothing arrives before its time", w.held(alert), False)
        w.visible(page.get_by_label(alert)).wait_for()
        w.expect("the static page registers no service worker", page.evaluate("navigator.serviceWorker.getRegistrations().then(r => r.length)"), 0)
        w.step(f"notification arrives at {height}", 500)
        w.tap_label(alert, wait=300)
        w.see("The rest is sealed. Look at your phone to read it.")
        w.expect("the words stay sealed until the face check", page.get_by_text("Your refund is ready to claim").count(), 0)
        w.see("Your refund is ready to claim")
        w.see("Signed by IRS and checked on this phone.")
        w.see("IRS is not told whether you opened this.")
        w.in_view("Choose an account")
        w.in_view("I wasn’t expecting this")
        w.step(f"notification opened at {height}", 500)
        w.tap("I wasn’t expecting this", wait=600)
        w.see("This goes to Login.gov, not to the sender.")
        w.step(f"report reasons at {height}", 400)
        w.tap("It asks for something it shouldn’t", wait=500)
        w.see("Login.gov will look into it")
        w.expect("IRS may still send", switch("Notifications from IRS").get_attribute("aria-checked"), "true")
        switch("Notifications from IRS").click()
        w.see("Off. IRS will reach you another way.")
        w.step(f"notification reported at {height}", 400)
        w.tap("Done", wait=600)
        w.see("You reported this")
        w.tap_label("Back", wait=600)
        w.see("Earlier")
        w.tap("Notification settings", wait=700)
        w.see("Agencies are not told what you choose here.")
        w.see("Always on, so a sign-in is never missed")
        w.expect("security alerts have no switch", page.get_by_role("switch", name="Security alerts", exact=True).count(), 0)
        w.expect("the report turned IRS off here too", switch("Notifications from IRS").get_attribute("aria-checked"), "false")
        switch("Status updates").click()
        w.expect("status updates are off", switch("Status updates").get_attribute("aria-checked"), "false")
        switch("Quiet hours").click()
        w.see("10 PM to 8 AM")
        w.tap("10 PM to 8 AM", wait=300)
        switch("Show who it’s from").click()
        w.see("Only “You have a new message”")
        w.see("A notification is never the only notice.")
        w.step(f"notification settings at {height}", 400)
        w.tap_label("Back", wait=600)
        w.tap_label("State Department. An update on your application", wait=300)
        w.see("Your passport renewal was approved")
        w.see("State Department is not told whether you opened this.")
        w.step(f"second notification at {height}", 400)
        w.tap("See your passport", wait=700)
        w.page.opened("login")
        w.expect("a link to the sender’s own site opens the card in Login", w.at("/passport"), True)
        w.step(f"the passport in Login at {height}", 400)
        w.go_back("america")
        w.tap_label("Back", wait=600)
        w.tap_label("Utah DWS. A review is due soon", wait=700)
        w.see("Utah Medicaid review")
        w.expect("the review notice opens the request", w.at("/renewal"), True)

    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(w.url + "?start=home")
    w.landed()
    page.get_by_text("Hold to choose a person").wait_for(state="detached")
    page.wait_for_timeout(2600)
    w.expect("no notice arrives in another start", page.get_by_label(" now ", exact=False).count(), 0)
    w.tap_label("Account and settings", wait=500)
    w.tap_label("Messages, 2 new", wait=600)
    w.see("A review is due soon")
    w.expect("only the review is waiting", page.get_by_text("An update on your application").count(), 0)
    w.step("inbox in an ordinary wallet", 400)

    page.goto(w.url + "?start=ana-verified")
    w.landed()
    page.get_by_text("Hold to choose a person").wait_for(state="detached")
    w.app("america")
    w.see("No messages yet")
    w.tap_label("All messages", wait=600)
    w.see("Nothing yet. When an agency you use has news for you, it shows up here.")
    w.step("empty inbox", 400)


MARKED = ("ask", "answer", "answer-no", "ask-senior", "ask-property", "ask-phone", "ready", "rosa-verified", "desk", "need", "need-clip", "need-jordan", "need-casey")

PEOPLE = [
    ("first", "First IRS sign-in", "", "Sign in to your account"),
    ("trump", "Trump Account claimed", "", "Mia’s account is claimed"),
    ("verified", "Already verified", "", "Sign in to the IRS"),
    ("america", "First time in America", "", "Login checks who you are once."),
    ("home", "Already signed in", "", "Addresses differ"),
    ("serif", "America in a serif", "", "Addresses differ"),
    ("forms", "Forms, already filled in", "/forms", "Apply for VA health care"),
    ("casey-home", "Signed in, on active duty", "", "Names differ"),
    ("renewal", "Medicaid review due", "", "Utah DWS: A review is due soon"),
    ("mismatch", "Review where records disagree", "", "Utah DWS: A review is due soon"),
    ("tow", "At the tow yard", "/tow", "Cinderwash Tow Yard"),
    ("income", "Income proof for a fee waiver", "/income-request", "Juniper Pool fee waiver"),
    ("refund", "Refund ready to claim", "/refund", "Where should it go?"),
    ("return", "A tax return to confirm", "", "IRS: A return was filed in your name. Was this you?"),
    ("return-stolen", "A tax return you didn’t file", "", "IRS: A return was filed in your name. Was this you?"),
    ("records", "Records to see and share", "/records", "See what agencies keep."),
    ("notices", "Messages from three agencies", "/notifications", "Every agency reaches you here."),
    ("casey", "Passport first", "", "Sign in to your account"),
    ("casey-verified", "Name change and a military ID", "", "Sign in to the IRS"),
    ("ana", "No Social Security number", "", "Sign in to your account"),
    ("ana-verified", "Verified with a taxpayer ID", "", "Sign in to the IRS"),
    ("computer", "Sign in on a computer", "", "Sign in to your account"),
    ("benefits", "Benefits after a life event", "/benefits", "What have you experienced?"),
    ("piv", "Add a PIV card", "/federal-read", "The card proves itself."),
    ("piv-reader", "A PIV card that needs a reader", "/federal-read", "The card proves itself."),
    ("piv-revoked", "A PIV card the agency revoked", "/employee", "A checker would now be told no."),
    ("cac", "Add a Common Access Card", "/federal-read", "The card proves itself."),
    ("ask", "Verify someone", "", "Casey Morgan"),
    ("answer", "Answer a volunteer", "", "Jordan Rivera"),
    ("answer-no", "One answer is No", "", "Jordan Rivera"),
    ("ask-senior", "Check a senior discount", "/verify-someone", "65 or older"),
    ("ask-property", "Check a veteran’s rating", "/verify-someone", "Disability rating 10% or more"),
    ("ask-phone", "Check for a phone discount", "/verify-someone", "Receives SSI"),
    ("ready", "Getting ready for a benefits appointment", "/proofs", "Open a program to show one code."),
    ("need", "Scanned an office’s poster", "/need", "Harlow County energy help"),
    ("need-clip", "Scanned a poster with no apps installed", "/need", "Harlow County energy help"),
    ("need-jordan", "Scanned a poster, and the answer is no", "/need", "Harlow County energy help"),
    ("need-casey", "Scanned a poster, and an agency has no record", "/need", "Harlow County energy help"),
    ("rosa-verified", "Proofs already collected", "", "Rosa Delgado"),
    ("desk", "A caseworker’s web page", "/desk", "Check a proof"),
    ("sealed-over", "Sealed income over the limit", "/seal", "Add your income to Login.gov, sealed"),
    ("sealed-va", "A VA rating, sealed", "/seal", "Add your rating to Login.gov, sealed"),
    ("sealed-medicare", "Medicare Part B, sealed", "/seal", "Add Part B to Login.gov, sealed"),
    ("sealed-utah", "Utah Medicaid, sealed", "/seal", "Add your coverage to Login.gov, sealed"),
    ("sealed", "Sealed income for a fee waiver", "/seal", "Add your income to Login.gov, sealed"),
    ("sealed-ssa", "Social Security earnings, sealed", "/seal", "Add your earnings to Login.gov, sealed"),
    ("checker", "At the pool’s desk", "/verifier", "Check an answer"),
]


def personas(w: Wallet):
    page = w.page

    def splash(start="verified"):
        page.goto(w.url + "?start=" + start)
        if page.front() != "irs":
            w.see("Hold to choose a person")

    def hold():
        box = page.get_by_role("button", name="Login.gov", exact=True).bounding_box()
        page.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
        page.mouse.down()
        page.wait_for_timeout(700)
        page.mouse.up()

    for height in (844, 664):
        page.set_viewport_size({"width": 390, "height": height})
        splash()
        page.evaluate("document.fonts.ready")
        w.in_view("Hold to choose a person", one_line=True)
        w.expect("the splash is one named control", page.get_by_role("button", name="Login.gov", exact=True).count(), 1)
        if w.shots:
            page.wait_for_timeout(300)
            page.screenshot(path=w.shots / f"splash-{height}.png")
        hold()
        w.see("Each one starts fresh at the beginning.")
        listed = [page.get_by_role("button", name=re.compile("^" + re.escape(title) + r"\. ")).count() for _, title, _, _ in PEOPLE]
        w.expect("every start is listed", listed, [1] * len(PEOPLE))
        w.expect("the current start is marked", page.get_by_role("button", name=re.compile(r"^Already verified\. .* Showing now\.$")).count(), 1)
        w.step(f"chooser from a hold, {height}", 700)
        w.tap_label("Close")
        w.landed()

    page.set_viewport_size({"width": 390, "height": 844})
    splash()
    page.mouse.move(195, 400)
    page.mouse.down()
    page.wait_for_timeout(150)
    page.mouse.up()
    w.landed()
    w.expect("a short press opens nothing", page.get_by_text("Each one starts fresh at the beginning.").count(), 0)

    for start, title, path, first in PEOPLE:
        splash("casey-verified" if start == "verified" else "verified")
        page.keyboard.press("p")
        w.see("Each one starts fresh at the beginning.")
        page.wait_for_timeout(500)
        w.visible(page.get_by_role("button", name=re.compile("^" + re.escape(title) + r"\. "))).click()
        if start == "computer":
            # This start opens no app. It puts a computer beside the phone, and the sign-in begins there.
            expect(w.shell.locator("#computer .site")).to_have_attribute("data-view", "irs")
            expect(w.shell.locator("#computer .site").get_by_role("heading", name=first)).to_be_visible()
            w.expect("computer starts on the computer, with no app open", page.front(), None)
            w.step("computer starts", 1500)
            continue
        w.see(first)
        w.expect(f"{start} lands on its first screen", w.at(path), True)
        w.step(f"{start} starts", 1500, marked=start in MARKED)
        if path in ("/verify-someone", "/proofs"):
            w.tap_label("Close" if path == "/verify-someone" else "Back", exact=True)
            w.landed()
            continue
        if path in ("/desk", "/need"):
            continue
        if path in ("/tow", "/income-request", "/federal-read", "/verifier"):
            w.tap_label("Close")
        elif path == "/seal":
            w.tap("Not now")
        elif path in ("/refund", "/employee"):
            w.tap_label("Back")
        elif path == "/benefits":
            w.tap_label("Back", 500)
        elif path in ("/records", "/forms"):
            w.home()
        elif path == "/notifications":
            w.tap_label("Dismiss notification", 400)
            w.tap_label("Back", 500)
        if start in ("first", "trump", "casey", "ana"):
            continue
        if start in ("renewal", "mismatch", "return", "return-stolen"):
            w.tap_label("Dismiss notification", 500)
        w.tap_label("Account and settings")
        w.see("Now: " + title)
        w.tap_label("Close")

    for start in ("utah", "irs", "jordan", "first"):
        splash(start)
        w.see("Sign in to your account")
        page.wait_for_load_state("networkidle")
    splash("verified")
    w.landed()
    w.tap_label("Account and settings")
    w.see("Now: Already verified")
    w.step("account names the start", 400)
    w.tap("Choose a person")
    w.see("Each one starts fresh at the beginning.")
    for _ in range(40):
        page.keyboard.press("Tab")
        if page.evaluate("document.activeElement?.getAttribute('aria-label') || ''").startswith("At the tow yard"):
            break
    page.keyboard.press("Enter")
    w.see("Cinderwash Tow Yard")
    w.expect("the keyboard chooses a start", w.at("/tow"), True)
    page.wait_for_load_state("networkidle")

    for height in (844, 664):
        page.set_viewport_size({"width": 390, "height": height})
        splash("first")
        w.see("Sign in to your account")
        page.wait_for_timeout(1300)
        w.tap_label("Continue with Login.gov")
        card = w.shell.get_by_role("dialog", name="Login App Clip")
        expect(card.get_by_text("App Clip · Part of the Login app, nothing to install")).to_be_in_viewport(ratio=1)
        page.wait_for_timeout(600)
        if w.shots:
            page.screenshot(path=w.shots / f"clip-{height}.png")
        card.get_by_role("button", name="Not now").click()
        w.see("Sign in to your account")
        w.expect("Not now puts the card away", card.count(), 0)
        w.tap_label("Continue with Login.gov")
        open_clip(w, "the IRS")
        w.see("Verify your identity")
        page.wait_for_timeout(900)
        w.step(f"first visit reaches the identity step, {height}", 300)

    splash("verified")
    w.landed()
    page.wait_for_timeout(1300)
    w.tap_label("Account and settings")
    w.tap("Start unverified")
    w.app("irs")
    w.see("Sign in to your account")
    w.tap_label("Continue with Login.gov")
    open_clip(w, "the IRS")
    w.see("Verify your identity")

    splash("verified")
    w.landed()
    page.wait_for_timeout(1300)
    w.tap_label("Account and settings")
    w.tap("Replay the opening")
    w.landed()

    splash("ana")
    w.see("Sign in to your account")
    page.wait_for_timeout(1300)
    w.tap_label("Continue with Login.gov")
    open_clip(w, "the IRS")
    w.see("Verify your identity")
    page.wait_for_timeout(900)
    w.tap("Other ways to verify")
    w.tap("Without an SSN")
    w.see("Agree and start")
    w.step("verifying without an SSN", 700)
    w.tap("Agree and start")
    page.get_by_role("button", name="Check with the IRS", disabled=False).wait_for(timeout=20000)
    w.step("passport read for the taxpayer ID", 500)
    w.tap("Check with the IRS")
    page.get_by_role("button", name="Finish verifying", disabled=False).wait_for(timeout=20000)
    w.step("the IRS record check", 500)
    w.tap("Finish verifying")
    w.see("Return to the IRS")
    w.step("verified with a taxpayer ID", 900)
    w.tap("Return to the IRS")
    w.see("Welcome, Ana Lima")
    w.step("Ana at the IRS", 700)
    w.tap_label("Signed in with Login.gov View sign-in activity")
    w.see("Passport chip, face, taxpayer ID on record")
    w.home()
    w.tap_label(CARDS["itin"], card=True)
    w.see("Checked with the IRS today")
    w.step("taxpayer ID card", 900)
    w.tap_label("Back")
    w.section("Show")
    w.see("Prove your taxpayer ID")
    w.home()
    w.tap_label("Account and settings")
    w.see("Read a passport chip")
    w.see("Read a license barcode")
    w.step("account with readers", 400)


def chip_reader(w: Wallet):
    """The chip reader on its own: the sample passport, then the sample identity card."""

    def shot(name, heading=None):
        if heading:
            w.page.get_by_text(heading, exact=True).scroll_into_view_if_needed()
            w.page.wait_for_timeout(300)
        print(f"{name:34s} -", flush=True)
        if w.shots:
            w.count += 1
            w.page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

    w.start(app="login")
    w.tap_label("Account and settings")
    w.tap("Read a passport chip")
    w.see("The keys to the sample chips")
    w.see("Read the sample card")
    shot("chip reader")
    w.tap("Read the sample passport")
    w.see("Opened with PACE")
    w.see("Encrypted with AES-128")
    w.see("PACE with the generic mapping on Brainpool P256r1")
    w.see("ECDH on Brainpool P256r1, AES-128")
    w.see("ECDSA, SHA-256")
    w.see("6 of 6 read match the signed list · data structure 1.7")
    w.see("no revocation list to check")
    w.see("By the sample country certificate")
    w.expect("the passport's checks for a copy pass", w.page.get_by_text("Passed", exact=True).count(), 2)
    w.expect("nothing failed on the passport", w.page.get_by_text("Failed", exact=True).count(), 0)
    shot("chip reader passport opened", "How it was opened")
    shot("chip reader passport signed", "Is it what the country signed?")
    w.tap("Read the sample card")
    w.see("Key: the card access number")
    w.see("Encrypted with AES-256")
    w.see("PACE with the Chip Authentication mapping on Brainpool P256r1 · strongest of 2 on offer")
    w.see("Brainpool P256r1, static key from EF.CardSecurity")
    w.see("RSA, SHA-256")
    w.see("NIA OKAFOR")
    w.see("Card · issued by · number")
    w.see("4 of 4 read match the signed list · data structure 1.8")
    w.expect("the card's checks for a copy pass", w.page.get_by_text("Passed", exact=True).count(), 2)
    shot("chip reader card opened", "How it was opened")
    w.page.set_viewport_size({"width": 390, "height": 667})
    w.page.wait_for_timeout(300)
    w.see("Read the sample passport")
    shot("chip reader card short screen", "Is it the original chip?")
    w.page.set_viewport_size({"width": 390, "height": 844})


def readers(w: Wallet):
    page = w.page
    page.add_init_script("Object.defineProperty(window, 'DigitalCredential', { value: undefined })")

    def shot(name):
        page.wait_for_timeout(500)
        print(f"{name:34s} {', '.join(page.evaluate('window.__sfx.splice(0)')) or '-'}", flush=True)
        if w.shots:
            w.count += 1
            page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

    for height in (844, 664):
        w.start(height, app="login")
        w.tap_label("Account and settings")
        w.see("Read an ID nearby")
        w.expect("the iPhone-only reader is offered in a browser", page.get_by_text("Check an age in person", exact=True).count(), 0)
        w.tap("Ask for a mobile ID")
        w.see("No wallet here, so the sample wallet answers.")
        w.tap("Ask the sample wallet")
        w.see("ISO 18013-7 Annex C")
        w.see("Request signed")
        w.see("No signing service is set up, so the request went out unsigned")
        w.see("Every check passed.")
        shot(f"mobile ID asked without a signing service at {height}")
        w.tap_label("Close")
        w.tap("Read an ID nearby")
        w.see("No Bluetooth here, so a sample phone stands in.")
        w.expect("a tap is offered in a browser", page.get_by_text("Tap the phones together instead", exact=True).count(), 0)
        w.tap("Read the sample phone")
        w.see("Every check passed.")
        shot(f"nearby reader at {height}")
        w.tap_label("Close")


def benefits(w: Wallet):
    """The benefit finder: life events, questions asked once, the wallet's own answers, and one list across agencies."""
    page = w.page

    def switch(label):
        return w.visible(page.get_by_role("switch", name=label, exact=True))

    def count(heading):
        return w.visible(page.get_by_role("heading", name=re.compile("^" + heading + " · \\d+$"))).inner_text().split(" · ")[1]

    disabled = "You have a physical or mental impairment (including an emotional or learning problem) that is medically diagnosed."
    service = "Your disability was caused, or made worse by your active-duty military service."
    for height in (844, 664):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?start=benefits")
        w.see("Your answers stay on this phone.")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        w.expect("the start lands on the finder", w.at("/benefits"), True)
        for event, n in (("Death of a loved one", 33), ("Living with a disability or an illness", 22), ("Approaching retirement", 18)):
            w.see(event)
            w.see(f"{n} benefits")
        for fact, source in (("Born 04/12/1988", "Your verified identity"), ("Married", "Your marriage record")):
            w.see(fact)
            w.see(source)
        # The passport and the veteran ID are in Login. America was not given them, so it asks.
        w.expect("America doesn’t know what Login holds", page.get_by_text("U.S. citizen", exact=True).count(), 0)
        w.step(f"life events at {height}", 400)
        w.tap("Living with a disability or an illness", wait=700)
        w.see("See 14 benefits")
        w.expect("a fact America was given is not asked again", page.get_by_text("Your marital status is").count(), 0)
        w.expect("nothing is typed", w.visible(page.locator("input:not([type=checkbox]), textarea")).count(), 0)
        w.step(f"benefit questions at {height}", 400)
        page.get_by_role("radiogroup", name="Did you (the applicant) serve in the active military, naval or air service?").get_by_role("radio", name="Yes").click()
        switch(disabled).click()
        switch(service).click()
        w.step(f"benefit questions answered at {height}", 400)
        w.tap("See 14 benefits", wait=700)
        w.expect("two benefits fit", count("You may be eligible"), "2")
        w.expect("the rest stay open", count("Answer more to find out"), "12")
        w.expect("age and marriage rule out the others", count("Probably not for you"), "8")
        w.step(f"benefits found at {height}", 400)
        w.tap("Disability Compensation", wait=700)
        w.see("You meet every requirement listed.")
        w.see("How to apply at va.gov")
        w.step(f"one benefit at {height}", 400)
        w.tap_label("Back", wait=500)
        w.tap_label("Back", wait=500)
        switch(disabled).click()
        w.tap_label("Back", wait=500)
    # Someone with no veteran ID, passport or marriage record is asked everything and assumed to be nothing.
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(w.url + "?start=ana-verified")
    page.get_by_text("Hold to choose a person").wait_for(state="detached")
    w.open("Find benefits", wait=700)
    w.expect("no card answers citizenship for Ana", page.get_by_text("U.S. citizen", exact=True).count(), 0)
    w.expect("no card answers service for Ana", page.get_by_text("You served in the military", exact=True).count(), 0)
    w.tap("Approaching retirement", wait=700)
    w.see("Did you (the applicant) serve in the active military, naval or air service?")
    w.see("See 7 benefits")  # Ana is 35: her age alone rules out what starts at 50, 60, 62 or 65.
    w.step("Ana is asked everything", 400)
    w.expect("finding benefits is not a share", page.evaluate("document.body.innerText").count("Shared"), 0)


def no_text(w: Wallet):
    """Signing in with the app answering instead of a text: one page is the phone, a second is the sign-in screen."""
    page = w.page
    node = shutil.which("node") or sys.exit("The sign-in screens are checked against idp-mock, which needs node on the PATH.")
    env = {**os.environ, "IDP_PORT": "4180", "AGENCY_PORT": "4190", "IDP_FRONTEND": w.url, "IDP_ORIGINS": "", "MOCK_SMS": "existing"}
    mock = subprocess.Popen([node, os.path.join(os.path.dirname(BUILD), "idp-mock", "server.mjs")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sent = lambda: json.load(urllib.request.urlopen("http://127.0.0.1:4180/mock/inbox"))["sent"]

    def sign_in(p):
        p.goto(w.url + "?start=approve")
        p.get_by_text("Hold to choose a person").wait_for(state="detached")
        p.get_by_text("Sign in", exact=True).locator("visible=true").last.click()
        p.get_by_label("Fill in Jordan Rivera · authentication app", exact=True).locator("visible=true").last.click()
        p.get_by_role("button", name="Sign in").locator("visible=true").last.click()

    def number(p):
        label = p.locator('[aria-label^="Your number is"]').locator("visible=true").last
        label.wait_for()
        return label.get_attribute("aria-label").split()[-1]

    try:
        page.wait_for_timeout(800)
        page.set_viewport_size({"width": 390, "height": 844})
        # The phone: sign in the old way once, and add the app.
        sign_in(page)
        w.see("Code from your authentication app")
        w.visible(page.get_by_text("Use code", exact=False)).click()
        w.tap("Continue", wait=800)
        w.tap("Manage your account", wait=800)
        w.see("Stop relying on text messages")
        w.step("account asks to move off text messages", 400)
        w.tap("Stop relying on text messages", wait=800)
        w.expect("a phone number can no longer be added", page.get_by_text("Text message", exact=True).count(), 0)
        w.tap("Login app", wait=600)
        w.see("It answers instead of a text message.")
        w.step("add this phone", 400)
        w.tap("Use this phone", wait=1200)
        w.see("Sign-in method added")
        w.tap("Back to your account", wait=900)
        w.expect("the account no longer asks", page.get_by_text("Stop relying on text messages", exact=True).count(), 0)
        w.tap("Sign-in requests", wait=900)
        w.see("Nothing is waiting.")
        w.see("Type this on the sign-in screen")
        w.step("nothing waiting, and the offline code", 400)

        # The sign-in screen, in a second page: the app is asked first, and it shows a number.
        # A separate browser profile: the sign-in screen holds none of the phone's keys.
        other = Phone(page.context.browser.new_context(viewport={"width": 390, "height": 844}).new_page())
        problems = []
        other.on("console", lambda m: problems.append(m.text) if m.type == "error" else None)
        sign_in(other)
        shown = number(other)
        w.expect("the phone is told nothing in the alert", [m["text"] for m in json.load(urllib.request.urlopen("http://127.0.0.1:4180/mock/inbox"))["messages"] if m["kind"] == "push"], ["Login.gov: Is this you signing in?"])
        page.bring_to_front()
        w.see("Is this you signing in?")
        w.expect("three numbers to choose from", page.get_by_role("button", name=re.compile(r"^Number \d\d$")).locator("visible=true").count(), 3)
        w.step("the phone asks", 400)
        page.get_by_role("button", name=f"Number {shown}").locator("visible=true").last.click()
        w.see("This phone signed your answer. No code was typed and no text message was sent.")
        w.step("the phone answered", 400)
        other.bring_to_front()
        other.get_by_text("You’re signed in", exact=True).locator("visible=true").last.wait_for()

        # No: the sign-in stops and the sign-in screen says why.
        other.get_by_text("Manage your account", exact=True).locator("visible=true").last.click()
        other.get_by_role("button", name="Sign out").locator("visible=true").last.click()
        sign_in(other)
        number(other)
        page.bring_to_front()
        w.tap("Done", wait=600)
        w.tap("Sign-in requests", wait=600)
        w.see("Is this you signing in?")
        w.tap("No, it’s not me", wait=600)
        w.see("Nobody was let in.")
        w.step("the phone said no", 400)
        other.bring_to_front()
        other.get_by_text("This sign-in was turned down in the app.", exact=True).locator("visible=true").last.wait_for()
        w.expect("no text message was sent at any point", sent()["sms"], 0)
        w.expect("the sign-in screen raised no errors", [p for p in problems if "403" not in p], [])
        other.close()
        page.bring_to_front()
    finally:
        mock.terminate()
        mock.wait()


def federal(w: Wallet):
    page = w.page
    pin_field = 'input[aria-label="Card PIN"]'

    def begin(start, height):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?start=" + start)
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")

    def read(title):
        w.see(title)
        w.expect("the start lands on the card read", w.at("/federal-read"), True)
        for answer in ("Genuine", "Trusted", "In date", "Not revoked"):
            w.see(answer)
        w.see("Enter the card’s PIN")
        w.in_view("Add without the PIN")
        w.step("card read and checked", 700)

    def pin_step(name):
        page.wait_for_timeout(500)
        w.expect(f"{name} has one field, for the PIN", page.locator("input:visible, textarea:visible").count(), 1)
        w.expect(f"{name} hides what is typed", page.locator(pin_field).get_attribute("type"), "password")
        w.expect(f"{name} turns autofill off", page.locator(pin_field).get_attribute("autocomplete"), "off")
        w.see("Never type a real PIN here.")
        w.in_view("Tries left")
        print(f"{name:34s} {', '.join(page.evaluate('window.__sfx.splice(0)')) or '-'}", flush=True)
        if w.shots:
            w.count += 1
            page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

    def kept_out(pin):
        w.expect("the PIN is not in the address", pin in page.url, False)
        w.expect("the PIN is not on any screen", pin in page.locator("body").inner_text(), False)
        stored = page.evaluate("JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage), document.cookie])")
        w.expect("the PIN is not stored", pin in stored, False)

    def active():
        return " ".join(page.locator('[role="region"]:not([inert])').evaluate_all("els => els.map(el => el.innerText)"))

    def shown(first, *more, absent=()):
        w.tap("Show a code")
        w.see("Tap to renew.")
        w.tap("See what they see")
        w.see(first)
        for text in more:
            w.see(text)
        for text in absent:
            w.expect(f"{text} is not sent", text in active(), False)

    for height in (844, 664):
        begin("piv", height)
        w.expect("the wallet starts without the card", "employee" in w.order(), False)
        read("Add your PIV card")
        w.see("Internal Revenue Service")
        w.tap("Enter the card’s PIN")
        w.see("The PIN goes to the card and nowhere else.")
        w.expect("the card says how many tries are left before any PIN is sent", w.visible(page.get_by_text("5", exact=True)).count(), 1)
        pin_step("card PIN")
        page.fill(pin_field, "111111")
        w.tap_label("Unlock the card")
        w.see("The card refused that PIN. 4 tries left.")
        w.expect("the field is emptied after a try", page.locator(pin_field).input_value(), "")
        pin_step("wrong PIN")
        w.tap("Fill in the invented PIN")
        typed = page.locator(pin_field).input_value()
        w.expect("the invented PIN is six to eight digits", typed.isdigit() and 6 <= len(typed) <= 8, True)
        w.tap_label("Unlock the card")
        w.landed()
        page.wait_for_timeout(900)
        w.expect("the card arrives last in the pocket", w.order()[-1], "employee")
        kept_out(typed)
        w.step("card in the pocket", 700)
        w.card("employee")
        w.see("Your PIV card was read today")
        w.step("federal employee from the card", 700)
        shown("Federal employee confirmed", "Verified by Login.gov", "Not sent: agency, name, card numbers", absent=("Jordan Rivera", "Internal Revenue Service"))
        w.expect("no agency mark with the agency hidden", page.get_by_test_id("tile-employee").count(), 0)
        w.step("checker sees status only", 700)
        w.tap("Done")
        w.tap("Agency")
        shown("Federal employee confirmed", "Internal Revenue Service", absent=("Jordan Rivera",))
        w.tap("Done")
        w.tap("Name")
        w.in_view("How it was checked")
        shown("Federal employee confirmed", "Jordan Rivera", "Card and PIN")
        w.step("checker sees name and level", 700)
        w.tap("Done")
        w.tap_label("Add to your phone’s wallet")
        w.see("Login.gov issues a separate copy.")
        w.step("copy to the phone wallet", 400)
        w.tap("Done")
        w.tap_label("Back")
        w.tap("Activity")
        for line in ("PIV card read", "Federal employee card issued · card and PIN", "Federal employee · Status, agency, name"):
            w.see(line)
        kept_out(typed)
        w.step("activity after adding a card", 400)

    begin("piv", 844)
    read("Add your PIV card")
    w.tap("Add without the PIN")
    w.landed()
    page.wait_for_timeout(900)
    w.card("employee")
    w.tap("Name")
    w.see("Card only")
    shown("Federal employee confirmed", "Jordan Rivera", "Card only")
    w.step("checker sees card only", 700)

    begin("piv", 844)
    read("Add your PIV card")
    w.tap("Enter the card’s PIN")
    for left in (4, 3, 2):
        page.fill(pin_field, "222222")
        w.tap_label("Unlock the card")
        w.see(f"{left} tries left.")
    page.fill(pin_field, "222222")
    w.tap_label("Unlock the card")
    w.see("The card says it has 1 try left.")
    w.expect("the app stops asking at one try left", page.locator("input:visible").count(), 0)
    w.step("one try left", 500)
    w.tap("I am sure of the PIN")
    page.fill(pin_field, "222222")
    w.tap_label("Unlock the card")
    w.see("Only the agency that issued the card can unblock it.")
    w.expect("a blocked card takes no more PINs", page.locator("input:visible").count(), 0)
    w.step("card blocked", 500)
    w.tap("Add without the PIN")
    w.landed()
    page.wait_for_timeout(900)
    w.expect("a blocked PIN still leaves the no-PIN card", w.order()[-1], "employee")

    for height in (844, 664):
        begin("piv-reader", height)
        read("Add your PIV card")
        w.tap("Enter the card’s PIN")
        w.see("This card needs a reader for its PIN.")
        w.expect("no PIN is asked for", page.locator("input:visible").count(), 0)
        w.step("card needs a reader", 500)
        w.tap("Add without the PIN")
        w.landed()

        begin("piv-revoked", height)
        w.expect("the start lands on the card", w.at("/employee"), True)
        w.see("Your agency revoked the PIV card this came from")
        w.in_view("Show a code anyway")
        w.step("card withdrawn", 2200)
        w.tap("Show a code anyway")
        w.tap("See what they see")
        w.see("Not confirmed")
        w.see("Withdrawn by the issuer.")
        w.expect("a withdrawn card confirms nothing", "confirmed" in active().replace("Not confirmed", ""), False)
        w.step("checker refuses a withdrawn card", 500)
        w.tap("Done")
        w.tap("Remove this card")
        page.wait_for_timeout(900)
        w.expect("removing it takes it out of the pocket", "employee" in w.order(), False)

        begin("cac", height)
        w.expect("Casey starts without the CAC", "cac" in w.order(), False)
        read("Add your CAC")
        w.see("Department of Defense")
        w.tap("Enter the card’s PIN")
        w.tap("Fill in the invented PIN")
        w.tap_label("Unlock the card")
        w.landed()
        page.wait_for_timeout(900)
        w.expect("the CAC arrives last in the pocket", w.order()[-1], "cac")
        w.card("cac")
        w.see("At a checkpoint they will see")
        w.step("CAC from the card", 500)

    begin("cac", 844)
    read("Add your CAC")
    w.tap("Add without the PIN")
    w.landed()
    page.wait_for_timeout(900)
    w.card("cac")
    w.tap_label("Anywhere else. Show a code that says only that you serve.")
    w.see("Tap to renew.")
    w.tap("See what they see")
    w.see("Uniformed service confirmed")
    w.see("Card only")
    w.expect("no name is sent", "Casey Morgan" in active(), False)
    w.step("checker sees service only", 700)


MARKED = ("ask", "answer", "answer-no", "ask-senior", "ask-property", "ask-phone", "ready", "rosa-verified", "desk", "need", "need-clip", "need-jordan", "need-casey")
WATCH = """
  const deliver = BroadcastChannel.prototype.postMessage;
  window.shots = 0;
  BroadcastChannel.prototype.postMessage = function (message) {
    if (this.name.startsWith('login-sample-camera:') && message !== 'scan') {
      if (Object.keys(message).sort().join() !== 'data,height,width' ||
          !(message.data instanceof Uint8ClampedArray) ||
          message.width !== message.height || message.data.length !== message.width ** 2 * 4)
        throw new Error('Only camera pixels can cross');
      window.shots++;
      window.lastShot = message;
      if (window.damage) message.data.fill(255);
      if (window.replay) message = window.replay;
    }
    return deliver.call(this, message);
  };
"""
PRIVATE = ["Rivera", "Delgado", "04/12", "1988", "08/11", "1959", "72410", "72,410", "19,840", "19840", "1,180", "A06853247", "SSN"]


def pair(w: Wallet, starts, height):
    page = w.page
    others = []
    page.set_viewport_size({"width": 390, "height": height})
    page.goto(w.url + "?start=" + starts[0])
    for start in starts[1:]:
        other = Phone(page.context.new_page())
        phone = Wallet(other, w.url, w.shots)
        other.set_viewport_size({"width": 390, "height": height})
        other.goto(w.url + "?start=" + start)
        others.append(phone)
    for phone in (w, *others):
        phone.page.get_by_text("Hold to choose a person").wait_for(state="detached")
        phone.page.evaluate("document.fonts.ready")
        phone.page.evaluate("() => {" + WATCH + "}")
        phone.sent = []
        if not getattr(phone, "listening", False):
            phone.listening = True
            phone.page.on("request", lambda r, phone=phone: phone.quiet and "/assets/" not in r.url and phone.sent.append(r.url))
        phone.quiet = False
    return others


def go_quiet(*phones):
    for phone in phones:
        phone.quiet = True


def close_pair(w: Wallet, others):
    for phone in (w, *others):
        assert not getattr(phone, "sent", []), phone.sent
        phone.quiet = False
    for phone in others:
        phone.page.close()
        w.errors.extend(phone.errors)
        w.failed.extend(phone.failed)


def private_copy(p, words, absent=PRIVATE):
    copy = p.locator('[role="region"]:not([inert])').last.inner_text()
    for text in words:
        assert text in copy, (text, copy)
    for text in absent:
        assert text not in copy, (text, copy)


def shown_code(phone, title, minutes="[45]"):
    region = phone.page.get_by_role("region", name=title)
    expect(region).to_be_visible()
    expect(region.get_by_text("Expires in")).to_be_in_viewport(ratio=1)
    expect(region.get_by_text(re.compile(rf"^{minutes}:[0-5][0-9]$"))).to_be_visible()
    canvas = region.locator("canvas")
    expect(canvas).to_be_in_viewport(ratio=1)
    dimensions = canvas.evaluate("""c => {
      const data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      return [c.width, c.height, data.filter((x,i)=> i%4===0 && x===0).length / c.width**2]
    }""")
    assert dimensions[0] == dimensions[1] >= 440 and 0.22 < dimensions[2] < 0.55, dimensions
    return dimensions[:2]


def scan_with(phone, action):
    if action == "Scan a request":
        phone.section("Home")
    phone.visible(phone.page.get_by_role("button", name=action)).click()
    phone.in_view("Browser harness", one_line=True)
    phone.in_view("Cancel", one_line=True)


def verify_people(w: Wallet):
    page = w.page
    questions = ["Are you under 55?", "Was your 2025 adjusted gross income under $80,000?", "Are you a veteran?"]
    topics = ["Under 55", "2025 adjusted gross income under $80,000", "Veteran"]
    sources = ["Login.gov", "IRS", "VA"]
    holder = other = None
    others = []

    def start(height, sample="answer"):
        nonlocal holder, other, others
        close_pair(w, others)
        others = pair(w, ["ask", sample], height)
        holder = others[0]
        other = holder.page
        for phone in (w, holder):
            phone.landed()
            expect(phone.page.get_by_role("button", name="Scan a request")).to_be_in_viewport(ratio=1)
            expect(phone.page.get_by_role("button", name="Add a credential or relationship")).to_be_in_viewport(ratio=1)
            expect(phone.page.get_by_text("Verify someone")).to_have_count(0)
            phone.see("Concept, sample data")
        go_quiet(w, holder)

    def picker():
        w.open("Verify someone")
        w.see("Common checks")

    def change(agency, remove, add):
        w.tap_label("Remove " + remove)
        w.tap_label("Add another question")
        w.tap_label(agency)
        page.get_by_role("checkbox", name=add, exact=True).click()
        w.tap("Done")

    def choose(changes=(), read=True, count=3):
        picker()
        expect(page.get_by_role("button", name="Choose what to ask")).to_be_disabled()
        w.see("Choose a check, or add a question.")
        expect(page.get_by_role("radio", checked=True)).to_have_count(0)
        page.get_by_role("radio", name=re.compile("^Cinder Mill grant")).click()
        expect(page.get_by_role("radio", name=re.compile("^Cinder Mill grant"), checked=True)).to_have_count(1)
        for item in changes:
            change(*item)
        label = f"Ask {count} questions"
        w.see(label)
        w.see("They see your name and can decline.")
        for agency in sources:
            w.see(agency + " · Yes or no")
        w.step("grant questions", 500, marked=True)
        shown = page.evaluate("window.shots")
        w.tap(label)
        shown_code(w, "Show your request")
        private_copy(page, ["Casey Morgan", f"{count} questions"])
        w.see("Let them scan first. Then scan their reply.")
        expect(page.get_by_role("button", name="Browser harness: Open the other phone")).to_be_in_viewport(ratio=1)
        assert shown == page.evaluate("window.shots")
        if read:
            scan_with(holder, "Scan a request")
            holder.see(f"Casey Morgan · {count} questions")
            holder.see("Review answers")
            holder.see("Decline")
            assert page.evaluate("window.shots") == shown + 1

    def prepare(decline=False, asked=3):
        previous = other.evaluate("window.shots")
        count = 0 if decline else other.get_by_role("switch", checked=True).count()
        if decline:
            holder.tap("Decline")
        else:
            other.get_by_role("button", name=re.compile("Show .*Face ID")).click()
            other.get_by_label("Face ID passed", exact=True).wait_for()
        dimensions = shown_code(holder, "You declined" if decline else "Show your proof")
        summary = f"{asked} questions · {count} " + ("answer" if count == 1 else "answers")
        private_copy(other, ["For Casey Morgan", summary])
        holder.see("Nothing else is in this code.")
        holder.see("Casey sees only “Declined.”" if decline else "Only Casey can read your answers.")
        assert other.evaluate("window.shots") == previous
        return dimensions

    def finish():
        for phone in (w, holder):
            phone.tap("Done")

    def history(phone, title, count):
        phone.tap("Activity")
        phone.see("Questions and answers")
        phone.see(title)
        phone.see(count)
        phone.step("grant activity " + ("asker" if phone is w else "answerer"), 450, marked=True)

    try:
        for height, run in [(844, "yes"), (664, "no"), (664, "skip"), (844, "decline")]:
            start(height, "answer-no" if run == "no" else "answer")
            choose()
            private_copy(other, ["Verified name", "Cinder Mill", "isn’t verified", *questions, *sources])
            holder.see("Choose which answers go in your code.")
            expect(other.get_by_role("switch", checked=True)).to_have_count(2 if run == "no" else 3)
            if run == "no":
                holder.see("at least $80,000")
                holder.see("Show 2 with Face ID")
                holder.tap_label("Share “No”")
            if run == "skip":
                holder.tap_label("Share “Yes” for “Was your 2025 adjusted gross income")
                holder.see("IRS · Not in code")
            count = 2 if run == "skip" else 3
            holder.see(f"Show {count} with Face ID")
            holder.step(f"grant review {run} at {height}", 500, marked=True)
            prepare(run == "decline")
            scan_with(w, "Scan their reply")
            w.see("Reply code read")
            if run == "decline":
                w.see("No answers were shared.")
                expect(page.get_by_role("region", name="Declined").get_by_text(re.compile(r"^(Yes|No|Not shared)$"))).to_have_count(0)
            else:
                w.see("Their answers")
                private_copy(page, [*topics, "Nothing else was shared.", f"{count} answers verified", f"Proofs from {count} agencies checked here"])
                region = page.get_by_role("region", name="Their answers")
                middle = {"yes": "Yes", "no": "No", "skip": "Not shared"}[run]
                expect(region.get_by_text(re.compile(r"^(Yes|No|Not shared)$"))).to_have_text(["Yes", middle, "Yes"])
                for agency in sources:
                    expect(region.get_by_text(agency, exact=True)).to_have_count(0 if run == "skip" and agency == "IRS" else 1)
                if run == "skip":
                    w.see("“Not shared” can mean skipped, or no record. It is not a No.")
            assert other.evaluate("window.shots") == 1
            w.step("grant result " + run, 500, marked=True)
            holder.step("grant reply code " + run, 500, marked=True)
            finish()
            status = "No answers shared" if run == "decline" else f"{count} of 3 answered"
            history(w, "You asked", status)
            history(holder, "Casey Morgan asked", status)
            for phone in (w, holder):
                phone.see("2025 adjusted gross income under $80,000 · IRS")
                phone.see("Veteran · VA")
                phone.see("Under 55 · Login.gov")
                if run == "skip":
                    phone.see("Not shared")
            assert "Jordan" not in page.get_by_role("tabpanel", name="Activity").inner_text()
            if run in ("yes", "decline"):
                other.evaluate("window.replay = window.lastShot")
                choose([("Internal Revenue Service", "2025 adjusted gross income under $80,000", "2025 adjusted gross income under $40,000"),
                        ("Login.gov", "Under 55", "65 or older")])
                holder.see("Casey already asked about a different limit.")
                holder.see("IRS · Limit locked")
                holder.see("Login.gov · Limit locked")
                expect(other.get_by_role("switch")).to_have_count(1)
                holder.see("Show 1 with Face ID")
                prepare()
                scan_with(w, "Scan their reply")
                w.see("Use the reply to this request. Nothing saved.")
                other.evaluate("window.replay = null")
                w.tap("Scan again")
                w.see("Their answers")
                expect(page.get_by_role("region", name="Their answers").get_by_text("Not shared", exact=True)).to_have_count(2)
                w.step("limits and replay checked", 500, marked=True)

        start(664)
        choose([("Internal Revenue Service", "2025 adjusted gross income under $80,000", "2025 adjusted gross income under $40,000"),
                ("Login.gov", "Under 55", "65 or older")])
        holder.see("you’re under 65")
        holder.see("at least $40,000")
        expect(other.get_by_role("switch", checked=False)).to_have_count(2)
        holder.tap_label("Share “Yes”")
        holder.see("Turn on an answer or decline.")
        expect(other.get_by_role("button", name="Show with Face ID")).to_be_disabled()
        holder.tap_label("Share “No” for “Are you 65 or older")
        holder.tap_label("Share “No” for “Was your 2025 adjusted gross income")
        holder.tap_label("Close", exact=True)
        holder.tap_label("Casey is asking")
        expect(other.get_by_role("switch", checked=True)).to_have_count(2)
        holder.see("VA · Not in code")
        prepare()
        scan_with(w, "Scan their reply")
        w.see("Their answers")
        expect(page.get_by_role("region", name="Their answers").get_by_text(re.compile(r"^(Yes|No|Not shared)$"))).to_have_text(["No", "No", "Not shared"])
        w.step("two negative answers by choice", 500, marked=True)

        start(664)
        scan_with(holder, "Scan a request")
        holder.tap("Cancel")
        choose(read=False)
        scan_with(w, "Scan their reply")
        w.tap("Cancel")
        shown_code(w, "Show your request")
        page.evaluate("window.damage = true")
        scan_with(holder, "Scan a request")
        holder.see("Use a current request from someone else.")
        page.evaluate("window.damage = false")
        holder.tap("Scan again")
        holder.see("Review answers")
        prepare()
        other.evaluate("window.damage = true")
        scan_with(w, "Scan their reply")
        w.see("Use the reply to this request. Nothing saved.")
        w.tap("Cancel")
        w.tap_label("Close", exact=True)
        w.tap("Activity")
        expect(page.get_by_text("You asked", exact=True)).to_have_count(0)
        w.step("damaged codes save no answers", 500)
        shown_code(holder, "Show your proof")

        close_pair(w, others)
        others = []
        page.goto(w.url + "?start=verified&flags=verifySomeone")
        w.landed()
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        picker()
        page.get_by_role("radio", name="Age check: 21 or older").click()
        w.tap("Ask 1 question")
        with page.context.expect_page() as opened:
            w.tap_label("Browser harness: Open the other phone")
        peer = opened.value
        try:
            peer.get_by_role("button", name="Scan a request").click()
            review = peer.get_by_role("region", name="Review answers")
            expect(review.get_by_text("Jordan Rivera", exact=True)).to_be_visible()
            expect(review.get_by_text("Login.gov", exact=True)).to_be_visible()
            expect(review.get_by_text("Jordan says it’s for “Age check.” That isn’t verified.")).to_be_visible()
            review.get_by_role("button", name="Show 1 with Face ID").click()
            expect(peer.get_by_text("Only Jordan can read your answers.")).to_be_visible()
            scan_with(w, "Scan their reply")
            w.see("Their answers")
            private_copy(page, ["21 or older", "Login.gov", "Yes", "1 answer verified"])
            w.step("same app, roles reversed", 500, marked=True)
        finally:
            peer.close()
    finally:
        close_pair(w, others)


def fact_cases(w: Wallet):
    page = w.page
    others = []

    def run(asker, holder_start, height, expected, agencies, reveal=(), states=(), switches=None, note=None):
        nonlocal others
        close_pair(w, others)
        others = pair(w, [asker, holder_start], height)
        holder = others[0]
        other = holder.page
        go_quiet(w, holder)
        return holder, other

    def exchange(holder, other, shown, results, values=()):
        count = len(results)
        label = "Ask 1 question" if count == 1 else f"Ask {count} questions"
        w.see(label)
        w.tap(label)
        shown_code(w, "Show your request")
        scan_with(holder, "Scan a request")
        holder.see("Review answers")
        return count

    def finish(holder, other, results):
        other.get_by_role("button", name=re.compile("Show .*Face ID")).click()
        other.get_by_label("Face ID passed", exact=True).wait_for()
        shown_code(holder, "Show your proof")
        scan_with(w, "Scan their reply")
        w.see("Their answers")
        region = page.get_by_role("region", name="Their answers")
        expect(region.get_by_text(re.compile(r"^(Yes|No|Not shared|\d+)$"))).to_have_text(results)
        private_copy(page, ["Nothing else was shared."])

    try:
        for height in (844, 664):
            holder, other = run("ask-senior", "rosa-verified", height, None, None)
            w.see("Verify someone")
            expect(page.get_by_role("radio", name="Senior discount: 65 or older", checked=True)).to_have_count(1)
            w.see("65 or older")
            w.see("Login.gov · Yes or no")
            w.see("Casey Morgan asks for “Senior discount.” The purpose isn’t verified.")
            w.step(f"senior preset at {height}", 500, marked=True)
            exchange(holder, other, None, ["Yes"])
            private_copy(other, ["Are you 65 or older?", "Login.gov", "Casey says it’s for “Senior discount.” That isn’t verified.", "Only yes or no leaves your phone."], [])
            expect(other.get_by_role("switch", checked=True)).to_have_count(1)
            holder.step(f"senior review at {height}", 500, marked=True)
            finish(holder, other, ["Yes"])
            expect(page.get_by_role("region", name="Their answers").get_by_text("Login.gov", exact=True)).to_have_count(1)
            w.step(f"senior answer at {height}", 500, marked=True)

        holder, other = run("ask-property", "answer", 844, None, None)
        w.see("Veteran")
        w.see("Disability rating 10% or more")
        expect(page.get_by_text("VA · Yes or no")).to_have_count(2)
        w.step("property preset", 500, marked=True)
        exchange(holder, other, None, ["Yes", "Yes"])
        private_copy(other, ["Are you a veteran?", "Is your VA disability rating 10% or more?"], ["30%", "30 %"])
        finish(holder, other, ["Yes", "Yes"])
        private_copy(page, ["Veteran", "Disability rating 10% or more", "2 answers verified", "Zero-knowledge proof checked here"], ["30%", *PRIVATE])
        w.step("property answer", 500, marked=True)

        holder, other = run("ask-property", "rosa-verified", 664, None, None)
        exchange(holder, other, None, ["No", "No"])
        expect(other.get_by_role("switch", checked=True)).to_have_count(0)
        holder.see("Sharing every “No” tells Casey you aren’t a veteran and your rating is under 10%.")
        holder.see("Turn on an answer or decline.")
        holder.step("two No answers start off", 500, marked=True)
        holder.tap("Decline")
        shown_code(holder, "You declined")
        scan_with(w, "Scan their reply")
        w.see("No answers were shared.")

        holder, other = run("ask-property", "rosa-verified", 664, None, None)
        other.close()
        others.clear()
        peer_page = Phone(page.context.new_page())
        peer = Wallet(peer_page, w.url, w.shots)
        others.append(peer)
        peer_page.set_viewport_size({"width": 390, "height": 664})
        peer_page.goto(w.url + "?start=ana-verified&flags=verifySomeone")
        peer_page.get_by_text("Hold to choose a person").wait_for(state="detached")
        w.tap("Ask 2 questions")
        scan_with(peer, "Scan a request")
        peer.see("Review answers")
        peer.see("VA has no record for you")
        expect(peer_page.get_by_text("Can’t answer", exact=True)).to_have_count(2)
        expect(peer_page.get_by_role("switch")).to_have_count(0)
        peer.see("Nothing here can be answered. You can decline.")
        peer.see("Casey sees “Not shared,” the same as a skipped question.")
        expect(peer_page.get_by_role("button", name=re.compile("Face ID"))).to_have_count(0)
        peer.step("no record is not a No", 500, marked=True)
        peer.tap("Decline")

        holder, other = run("ask-phone", "rosa-verified", 844, None, None)
        w.see("Receives SSI")
        w.see("SSA · Yes or no")
        w.tap_label("Add another question")
        w.see("Coming later")
        for agency, count in [("Login.gov", 2), ("Internal Revenue Service", 5), ("Department of Veterans Affairs", 6), ("Social Security Administration", 6), ("Department of Defense", 4)]:
            w.see(agency)
        expect(page.get_by_text("6 facts · 1 chosen")).to_have_count(1)
        w.step("agencies to add from", 400, marked=True)
        w.tap_label("Coming later")
        for text in ["Enrolled in Medicaid", "States, CMS · One connection per state", "U.S. citizen", "A wrong answer costs a lot", "These can’t be asked yet."]:
            w.see(text)
        expect(page.get_by_role("switch")).to_have_count(0)
        expect(page.get_by_role("checkbox")).to_have_count(0)
        w.step("coming later", 400, marked=True)
        w.tap("Done")
        w.tap_label("Internal Revenue Service")
        page.get_by_role("checkbox", name="2025 adjusted gross income under $40,000", exact=True).click()
        page.get_by_role("switch", name="Ask: How many people are on their 2025 return?").click()
        expect(page.get_by_role("checkbox", name="2 or more on the 2025 return")).to_be_enabled()
        w.see("3 of 4 chosen. Two lines at most.")
        w.step("lines for the IRS", 400, marked=True)
        w.tap("Done")
        w.tap_label("Add another question")
        w.tap_label("Social Security Administration")
        page.get_by_role("checkbox", name="Monthly benefit under $2,000", exact=True).click()
        w.see("4 questions is the most one code holds.")
        expect(page.get_by_role("switch", name="Ask: Do they receive SSDI?")).to_be_disabled()
        w.tap("Done")
        expect(page.get_by_text("Add another question")).to_have_count(0)
        w.see("You’ll ask · 4 of 4")
        w.see("Asking as Casey Morgan. Two lines and 4 questions at most.")
        w.see("IRS · The number is shown")
        w.step("four questions from two agencies", 400, marked=True)
        exchange(holder, other, None, ["Yes", "2", "Yes", "Yes"])
        holder.see("Casey sees the number 2 itself, not only yes or no.")
        holder.see("IRS · The number is shown")
        expect(other.get_by_role("switch", checked=True)).to_have_count(4)
        holder.step("four answers to review", 500, marked=True)
        finish(holder, other, ["Yes", "2", "Yes", "Yes"])
        private_copy(page, ["People on the 2025 return", "IRS · The number is shown", "4 answers verified", "Proofs from 2 agencies checked here"])
        size = other.locator("canvas").last.evaluate("c => c.width")
        assert size >= 440, size
        w.step("largest reply read", 500, marked=True)
        w.tap("Done")
        w.tap("Activity")
        w.see("People on the 2025 return · IRS")
        w.see("Receives SSI · SSA")
        w.step("facts in activity", 400, marked=True)
    finally:
        close_pair(w, others)


def ready_cases(w: Wallet):
    page = w.page
    others = []
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])

    def press(phone, name):
        phone.visible(phone.page.get_by_role("button", name=re.compile("^" + name))).click()
        phone.page.wait_for_timeout(150)

    def face():
        page.get_by_role("button", name=re.compile("^Show code with")).click()
        shown_code(w, "Show this code")

    def add(title, agency, facts, found=True):
        press(w, title)
        w.see("What comes back")
        w.see(f"One approval. {agency} isn’t told where you use it.")
        w.step("add " + agency, 300, marked=True)
        page.get_by_role("button", name=re.compile("^Add with")).click()
        w.see("Found" if found else "Nothing to save")
        w.see("Added to your proofs." if found else f"{agency} has no record for you.")
        w.step("asked " + agency, 300, marked=True)
        w.tap("Done")
        w.see("Your proofs")
        w.see(f"{facts} facts · Expires" if found else f"{agency} has no record for you")

    def status(program):
        row = w.visible(page.get_by_role("button", name=re.compile("^" + program)))
        return row.inner_text().split("\n")[-1].strip()

    def desk_copy(d):
        return d.locator("body").inner_text()

    try:
        for height in (844, 664):
            close_pair(w, others)
            others = pair(w, ["ready", "desk"], height)
            desk = others[0]
            d = desk.page
            w.see("Your proofs")
            w.see("Open a program to show one code.")
            expect(page.get_by_role("button", name=re.compile("^Proof of income.*Add$"))).to_be_in_viewport(ratio=1)
            w.expect("only the pass is met from Login.gov alone", [status(p) for p in ["Senior Pass", "Lifeline", "SNAP", "Access Pass"]], ["Looks met", "Add SSA or IRS", "Add IRS", "Add SSA"])
            w.step(f"proofs to collect at {height}", 500, marked=True)
            press(w, "Proof of income")
            for text in ["2025 adjusted gross income", "Filed a 2025 return", "Household size", "No balance due", "Until next year’s return",
                         "Here the IRS signs each fact. In another draft the IRS app seals the figure and Login.gov attests to the seal."]:
                w.see(text)
            private_copy(page, [], PRIVATE)
            w.tap_label("Close", exact=True)
            add("Proof of income", "IRS", 4)
            w.expect("income unlocks three programs", [status(p) for p in ["Lifeline", "SNAP", "USCIS fee waiver", "Access Pass"]], ["Looks met", "Looks met", "Looks met", "Add SSA"])
            add("Social Security benefits", "SSA", 6)
            add("Military service", "DoD", 0, found=False)
            w.see("You may qualify · 6")
            w.see("“Looks met” covers only what can be checked here. The office decides.")
            w.step(f"proofs collected at {height}", 500, marked=True)
            press(w, "Proof of income")
            private_copy(page, ["$19,840", "2 people", "Only you see these values", "Dec 13, 2026", "Apr 15, 2027"], [])
            w.step("what the IRS proof holds", 300, marked=True)
            w.tap_label("Back", exact=True)
            press(w, "Military service")
            w.see("Department of Defense has no record for you, so there is nothing to prove from it.")
            w.tap_label("Back", exact=True)
            press(w, "Veteran property tax exemption")
            w.see("Add one more proof to check this.")
            expect(page.get_by_text("Add VA", exact=True).locator("visible=true")).to_have_count(2)
            w.step("a program that needs one more agency", 300, marked=True)
            w.tap_label("Back", exact=True)

            press(w, "SNAP")
            for text in ["Help buying food", "Decided by: your state’s SNAP office", "The code proves · 1 agency", "Household size, shown as a number", "IRS · They see 2",
                         "2025 adjusted gross income at or under $28,132", "IRS · They see Yes", "You meet what can be checked here.",
                         "This is the gross income test only, from last year’s return. The office looks at this month. The office decides."]:
                w.see(text)
            private_copy(page, [], PRIVATE)
            expect(page.get_by_role("radio", name="Any office", checked=True)).to_have_count(1)
            w.step(f"program to show at {height}", 400, marked=True)
            go_quiet(w, desk)
            face()
            private_copy(page, ["SNAP", "2 answers · Any office", "Anyone who copies it has five minutes. Show ID if asked."])
            w.step(f"prepared code at {height}", 400, marked=True)
            desk.see("Check a proof")
            desk.see("This page checks it here and sends nothing anywhere.")
            scan_with(desk, "Scan their code")
            desk.see("CHECKED")
            body = desk_copy(d)
            for text in ["SNAP", "Meets the checked requirement: income at or under 130% of the poverty guideline.", "People on the 2025 return", "2025 adjusted gross income at or under $28,132",
                         "Signed by IRS · Valid now", "not for this desk alone. Check a photo ID.", "Nothing else was shared: no name, no amount, no record. Your office decides."]:
                assert text in body, (text, body)
            for text in ["Rosa", *PRIVATE, "FRESH"]:
                assert text not in body, (text, body)
            w.expect("the desk sent nothing", desk.sent, [])
            desk.tap("Check another")
            scan_with(desk, "Scan their code")
            desk.see("Already checked here")
            desk.tap("Check another")

            desk.tap("Show this desk’s code first")
            desk.see("Have them scan this first.")
            w.tap("Done")
            press(w, "Lifeline")
            w.see("Receives SSI")
            w.see("SSA · They see Yes")
            press(w, "Scan the desk’s code instead")
            w.see("Bound to Harlow County benefits office.")
            expect(page.get_by_role("button", name="Send as a link")).to_have_count(0)
            w.step("bound to a desk", 300, marked=True)
            face()
            w.see("1 answer · For this desk only")
            w.see("Only the desk you scanned can accept it.")
            scan_with(desk, "Scan their code")
            desk.see("CHECKED · FRESH")
            desk.see("Meets the checked requirement: you receive SSI.")
            desk.see("Signed by SSA")
            desk.see("Made for this desk")
            desk.tap("Check another")

            w.tap("Done")
            press(w, "Senior Pass")
            w.see("62 or older")
            page.get_by_role("radio", name="Cinder Mill library").click()
            face()
            w.see("1 answer · Cinder Mill library")
            scan_with(desk, "Scan their code")
            desk.see("Made for a different desk")
            desk.tap("Check another")
            w.tap("Done")

            for phone in (w, desk):
                assert not phone.sent, phone.sent
                phone.quiet = False
            press(w, "SNAP")
            page.get_by_role("button", name="Send as a link").click()
            w.see("Link ready")
            for text in ["2 answers · Any office", "Works until", "In the link itself, after the #. No server holds it.", "Anyone who gets the link can check it until then. It names no one."]:
                w.see(text)
            w.step(f"link ready at {height}", 300, marked=True)
            page.get_by_role("button", name="Share the link").click()
            w.see("Link copied")
            link = page.evaluate("navigator.clipboard.readText()")
            assert "?start=desk#p=" in link and 1800 < len(link.split("#p=")[1]) < 2000, (len(link), link[:120])
            requests = []
            reader = Phone(page.context.new_page())
            reader.on("request", lambda r: requests.append(r.url))
            reader.goto(link)
            reader.get_by_text("CHECKED", exact=True).wait_for()
            text = reader.locator("body").inner_text()
            for want in ["SNAP", "2025 adjusted gross income at or under $28,132", "Sent as a link", "Good until"]:
                assert want in text, (want, text)
            assert requests and all("p=" not in u for u in requests), requests
            assert "#" not in reader.url, reader.url
            reader.close()
            again = Phone(page.context.new_page())
            again.goto(link)
            again.get_by_text("Already checked here").wait_for()
            again.close()
            w.tap_label("Close", exact=True)
            for _ in range(2):
                page.wait_for_timeout(500)
                if w.visible(page.get_by_label("Back", exact=True)).count():
                    w.tap_label("Back", exact=True)
            w.tap("Activity")
            w.see("Questions and answers")
            for text in ["Proof shown as a code", "Proof sent as a link", "Receives SSI · SSA", "People on the 2025 return · IRS", "4 facts added to your proofs", "No record found for you"]:
                w.see(text)
            w.step(f"proofs in activity at {height}", 300, marked=True)

        context = page.context.browser.new_context(viewport={"width": 390, "height": 664})
        try:
            late = Phone(context.new_page())
            late.clock.install()
            late.goto(w.url + "?start=rosa-verified")
            late.get_by_text("Hold to choose a person").wait_for(state="detached")
            phone = Wallet(late, w.url, None)
            phone.section("Benefits")
            press(phone, "Your proofs")
            press(phone, "Senior Pass")
            late.get_by_role("button", name=re.compile("^Show code with")).click()
            phone.see("Show this code")
            late.clock.fast_forward(300001)
            phone.see("Code expired")
            phone.see("The old code can’t be checked any more. A new one takes a second.")
            late.get_by_role("button", name=re.compile("^Make a new code with")).click()
            phone.see("Show this code")
            w.errors.extend(phone.errors)
            w.failed.extend(phone.failed)
            print(f"{'a code expires and is made again':34s} -", flush=True)
        finally:
            context.close()
    finally:
        close_pair(w, others)


def need_cases(w: Wallet):
    page = w.page
    others = []
    ENERGY = "1.7.1.d.6_3p150_16"

    def press(name, phone=None):
        phone = phone or w
        phone.visible(phone.page.get_by_role("button", name=re.compile("^" + name))).click()
        phone.page.wait_for_timeout(150)

    def arrive(need, start=None, height=844):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?" + (f"start={start}&" if start else "") + "need=" + need)
        w.see("What to bring · Concept, sample data")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(500)

    def hand(agency, values, send=True):
        press(f"Open the {agency} app")
        if agency == "IRS":
            page.opened("irs")
        w.see(f"Stand-in for the {agency} app · Concept, sample data")
        w.see("Send these to your America app?")
        for value in values:
            w.see(value)
        w.see(f"Signed by {agency}. {agency} isn’t told where you use it.")
        w.step(f"{agency} app asks before sending", 400, marked=True)
        if send:
            press("Send with")
        else:
            press("Cancel")
        w.see("Harlow County benefits office asks for this")

    try:
        for height in (844, 664):
            arrive(ENERGY, height=height)
            for text in ["Harlow County benefits office", "What to bring · Concept, sample data", "Harlow County energy help", "Household size",
                         "2025 adjusted gross income at or under 150% of the poverty guideline", "Receives retirement benefits", "From IRS", "From SSA",
                         "These facts come from more than one agency. The America app walks you through each one.",
                         "Anyone can print a code like this, and it isn’t signed. It only says what is asked. Nothing leaves your phone until you show a code. Paper records work too."]:
                w.see(text)
            w.expect("several agencies go to Login", page.get_by_role("button", name=re.compile("^Open the IRS app")).count(), 0)
            w.step(f"what to bring at {height}", 500, marked=True)
            press("Open the America app")
            w.see("0 of 2 agencies answered")
            w.see("Step 1 of 2. You approve in each agency’s app.")
            w.see("From a printed code · Not signed")
            w.see("Don’t have the IRS app?")
            expect(page.get_by_role("button", name=re.compile("^Open the IRS app"))).to_be_in_viewport(ratio=1)
            w.step(f"checklist at {height}", 500, marked=True)
            hand("IRS", ["$19,840", "2 people"], send=False)
            w.see("0 of 2 agencies answered")
            press("Open the IRS app")
            press("Browser harness: return a forged answer")
            w.see("That didn’t come from the IRS app for this request. Nothing was added.")
            w.see("0 of 2 agencies answered")
            w.step("a forged answer is refused", 400, marked=True)
            hand("IRS", ["$19,840", "2 people"])
            w.see("1 of 2 agencies answered")
            w.see("Step 2 of 2. You approve in each agency’s app.")
            w.step(f"one agency answered at {height}", 400, marked=True)
            w.tap_label("Close", exact=True)
            w.landed()
            page.get_by_role("tab", name="Benefits").click()
            press("Your proofs")
            press("Continue: Harlow County energy help")
            w.see("1 of 2 agencies answered")
            hand("SSA", ["Yes"])
            w.see("2 of 2 agencies answered")
            w.see("Ready. You meet what can be checked here.")
            w.step(f"ready at {height}", 400, marked=True)
            press("Get your code")
            w.see("Harlow County energy help")
            page.get_by_role("button", name=re.compile("^Show code with")).click()
            shown_code(w, "Show this code")
            w.step(f"the one code at {height}", 400, marked=True)

        arrive("1.7.1.w.6_3p150_16", start="rosa-verified")
        press("Open the America app")
        w.see("From a website link · Not signed")
        w.see("Ready. You meet what can be checked here.")
        w.see("2 of 2 agencies answered")
        press("Get your code")
        expect(page.get_by_role("button", name="Send back to the site")).to_be_visible()
        w.step("a site gets a link back", 400, marked=True)

        arrive("1.6.1.d.8_10a10")
        w.see("Veteran property tax exemption")
        w.see("Everything here comes from VA. Its app isn’t on this phone, so a small part of it opens instead. Nothing to install.")
        press("Open VA")
        w.see("App Clip · A small part of the VA app. Nothing to install. Stand-in, concept, sample data.")
        w.see("Make a code for Veteran property tax exemption")
        w.step("the VA clip card", 400, marked=True)
        press("Open$")
        w.see("App Clip · Stand-in for the VA app · Concept, sample data")
        w.see("Your VA record doesn’t meet this requirement, or there is no record. The office may count things a record doesn’t show, so you can still apply with paper.")
        press("Back")
        press("Use America instead")
        w.see("The VA app isn’t on this phone, so a small part of it opens. Nothing to install.")
        w.step("the agency app is not installed", 400, marked=True)
        press("App Clip won’t open")
        page.get_by_role("button", name=re.compile("^Add with")).click()
        w.see("Added to your proofs.")
        w.tap("Done")
        w.see("1 of 1 agencies answered")
        w.see("Not met by the checked facts. The office decides.")
        w.see("The facts on file don’t meet this requirement. The office may count things an agency record doesn’t show, so you can still apply with paper.")
        w.step("asked through Login.gov, and the answer is no", 400, marked=True)
        w.tap("Done")
        w.landed()

        arrive("1.6.1.d.8_10a10", start="need-casey")
        w.see("Everything here comes from VA, so its own app can make the proof. In this concept the VA app is a stand-in.")
        press("Open the VA app")
        w.see("Your VA record doesn’t meet this requirement, or there is no record. The office may count things a record doesn’t show, so you can still apply with paper.")
        w.step("the VA app has nothing to show", 400, marked=True)
        press("Back")
        press("Use America instead")
        press("Open the VA app")
        w.see("We have no record for you")
        w.see("Department of Veterans Affairs has nothing on file for these facts. Your America app will be told that, and nothing else.")
        w.step("the VA app has no record", 400, marked=True)
        press("Tell America")
        w.see("No record")
        w.see("This can’t be checked here. The office decides.")
        w.see("VA has no record for you, so this can’t be checked here. You can still apply with paper.")
        w.step("an agency with no record", 400, marked=True)

        for height in (844, 664):
            arrive(ENERGY, start="need-clip", height=height)
            w.see("The America app isn’t on this phone, so a small part of it opens instead. Nothing to install.")
            press("Open America")
            w.see("Collect proof for Harlow County energy help")
            w.see("App Clip · A small part of the America app. Nothing to install. Stand-in, concept, sample data.")
            w.step(f"the Login clip card at {height}", 400, marked=True)
            press("Open$")
            w.see("App Clip · Concept, sample data")
            w.see("0 of 2 agencies answered")
            w.see("The IRS app isn’t on this phone, so a small part of it opens. Nothing to install.")
            w.step(f"checklist in a clip at {height}", 400, marked=True)
            press("Open IRS")
            w.see("Send proof to your America app")
            w.step(f"the IRS clip card at {height}", 400, marked=True)
            press("Not now")
            w.see("0 of 2 agencies answered")
            press("Open IRS")
            press("Open$")
            w.see("App Clip · Stand-in for the IRS app · Concept, sample data")
            w.see("You are signed in to IRS for this one answer. Nothing is kept on this phone by IRS afterward.")
            w.see("$19,840")
            w.step(f"the IRS clip asks at {height}", 400, marked=True)
            press("Send with")
            w.see("1 of 2 agencies answered")
            press("Open SSA")
            press("Open$")
            press("Send with")
            w.see("2 of 2 agencies answered")
            w.see("Ready. You meet what can be checked here.")
            w.see("This county program is invented, to show facts from two agencies in one code. This is a small part of the America app. Get the app to keep these proofs for next time.")
            w.step(f"ready in a clip at {height}", 400, marked=True)

        arrive(ENERGY, start="need-jordan")
        press("Open the America app")
        press("Open the IRS app")
        press("Send with")
        w.see("Not met by the checked facts. The office decides.")
        w.see("The facts on file don’t meet this requirement. The office may count things an agency record doesn’t show, so you can still apply with paper.")
        w.step("the answer is no", 400, marked=True)

        for need, title, body in [
            ("2.7.1.d.6", "This code is newer than this page", "Update the America app to read it. Your proofs still work as they are."),
            ("1.2.1.d.3", "Not a code this page can read", "The code is damaged or was changed. Nothing was opened or sent."),
            ("1.99.1.d.14", "A program this page doesn’t know", "The code lists these facts. Check with the office before you share anything."),
        ]:
            arrive(need)
            w.see(title)
            w.see(body)
            w.step(title, 300, marked=True)
            press("Open Your proofs")
            w.see("Your proofs")
        arrive("1.2.1.d.6_3p130_14")
        w.see("This code lists something different from the usual SNAP requirements. The usual list is shown.")

        for height in (844, 664):
            close_pair(w, others)
            others = pair(w, ["need&need=1.2.1.d.6_3p130", "desk"], height)
            d = others[0].page
            w.see("SNAP")
            w.see("Everything here comes from IRS, so its own app can make the proof. In this concept the IRS app is a stand-in.")
            w.step(f"one agency, its own app at {height}", 400, marked=True)
            press("Open the IRS app")
            w.see("Stand-in for the IRS app · Concept, sample data")
            w.see("The office sees these answers and the agency that signed them. It doesn’t see the amount.")
            private_copy(page, ["People on the 2025 return", "2025 adjusted gross income at or under $28,132"], ["19,840", "Rosa", "Delgado"])
            w.step(f"the IRS app offers the code at {height}", 400, marked=True)
            go_quiet(w)
            press("Show code with")
            w.see("Show this code")
            w.step(f"the IRS app shows the code at {height}", 400, marked=True)
            scan_with(others[0], "Scan their code")
            others[0].see("CHECKED")
            others[0].see("Signed by IRS")
            w.expect("the phone sent nothing", w.sent, [])
            others[0].step(f"the desk checks the IRS app’s code at {height}", 400, marked=True)

        close_pair(w, others)
        others = pair(w, ["ready", "desk"], 844)
        d = others[0].page
        press("Show what you need", others[0])
        others[0].see("Applying for Harlow County energy help?")
        others[0].see("Point your phone’s camera here to see what to bring. You can prove it from your phone.")
        others[0].step("the office poster", 400, marked=True)
        w.tap_label("Back", exact=True)
        scan_with(w, "Scan a request")
        w.see("0 of 2 agencies answered")
        w.step("scanned inside the America app", 400, marked=True)
        with d.context.expect_page() as opened:
            others[0].tap("Browser harness: open it as a phone’s camera would")
        camera = opened.value
        expect(camera.get_by_text("Harlow County energy help")).to_be_visible()
        expect(camera.get_by_text("Receives retirement benefits")).to_be_visible()
        camera.close()

        close_pair(w, others)
        others = []
        # Another repository’s IRS app, with America opened on its own rather than in the phone.
        app = "https://apps.example/irs/"
        alone = w.url + "america/"
        page.route(app + "**", lambda route: route.fulfill(content_type="text/html", body="<!doctype html><title>Another app</title><p>An agency’s own app would open here.</p>"))

        def leave():
            press("Open the IRS app")
            page.wait_for_url(app + "?ask=*")
            text = page.url.split("?ask=")[1]
            ask = base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))
            w.expect("the request is version 1 for the IRS", list(ask[:2]), [1, 1])
            w.expect("it asks for household size and income", list(ask[26:29]), [2, 6, 3])
            w.expect("it returns to this app", ask[30:].decode(), alone)
            return ask[2:18]

        def back(reply):
            page.goto(alone + "#back=" + base64.urlsafe_b64encode(reply).decode().rstrip("="))
            w.see("Harlow County benefits office asks for this")
            w.expect("the return is taken out of the address", "#" in page.url, False)

        try:
            page.set_viewport_size({"width": 390, "height": 844})
            page.goto(alone + "?need=" + ENERGY + "&irs-app=" + app)
            w.see("What to bring · Concept, sample data")
            press("Open the America app")
            w.see("0 of 2 agencies answered")
            back(bytes([2, 1, 1]) + leave())
            w.see("0 of 2 agencies answered")
            w.see("Step 1 of 2. You approve in each agency’s app.")
            w.step("cancelled in another app, the row stays open", 400, marked=True)
            back(bytes([2, 1, 3]) + leave() + bytes(80))
            w.see("That didn’t come from the IRS app for this request. Nothing was added.")
            w.see("0 of 2 agencies answered")
            w.step("a forged return from another app is refused", 400, marked=True)
            page.goto(alone + "?start=desk&irs-app=" + app)
            press("Show what you need")
            page.get_by_role("button", name="SNAP").click()
            w.see(f"{len(app) + len('?need=1.2.1.d.6_3p130')} characters. It says what is asked and holds nothing about you. Paper records are welcome too.")
        finally:
            page.unroute(app + "**")
            page.evaluate("sessionStorage.clear()")
    finally:
        close_pair(w, others)


def code_squares(w: Wallet, label):
    """The squares of the code on screen, read from the drawing itself and without its quiet border."""
    side, d = w.visible(w.page.get_by_label(label, exact=True)).evaluate(
        """el => {
            const svg = el.closest('svg') || el.querySelector('svg');
            return [svg.viewBox.baseVal.width, svg.querySelector('path').getAttribute('d')];
        }"""
    )
    w.expect(f"{label} is drawn as squares only", bool(re.fullmatch(r"(?:M\d+ \d+h\d+v1h-\d+z)+", d)), True)
    rows = [[False] * (int(side) - 8) for _ in range(int(side) - 8)]
    for x, y, run in re.findall(r"M(\d+) (\d+)h(\d+)v1h-\d+z", d):
        for i in range(int(run)):
            rows[int(y) - 4][int(x) - 4 + i] = True
    return rows


def show_to_camera(rows, path: Path, width=1280, height=720):
    """A still video of a code for a browser's stand-in camera: dark squares on white, with the quiet border."""
    scale = min(6, height // (len(rows) + 8))
    side = (len(rows) + 8) * scale
    left, top = (width - side) // 2, (height - side) // 2
    white, black, grey = b"\xeb", b"\x10", b"\xb4"
    edge = grey * left, grey * (width - left - side)
    quiet = edge[0] + white * side + edge[1]
    lines = [grey * width] * top + [quiet] * (4 * scale)
    for row in rows:
        squares = b"".join((black if dark else white) * scale for dark in row)
        lines += [edge[0] + white * (4 * scale) + squares + white * (4 * scale) + edge[1]] * scale
    lines += [quiet] * (4 * scale) + [grey * width] * (height - top - side)
    frame = b"FRAME\n" + b"".join(lines) + b"\x80" * (width * height // 2)
    path.write_bytes(f"YUV4MPEG2 W{width} H{height} F10:1 Ip A1:1 C420jpeg\n".encode() + frame * 4)


def sealed(w: Wallet):
    """A sealed income amount. First alone, as the published page runs it. Then with a Login.gov service signing the
    seals and a second device asking, scanning and checking, each device reading the other's screen by camera."""
    page = w.page
    node = shutil.which("node") or sys.exit("The sealed income check runs idp-mock, which needs node on the PATH.")
    service = "http://127.0.0.1:4180"
    origin = "{0.scheme}://{0.netloc}".format(urlsplit(w.url))
    question = "Was your 2025 adjusted gross income under $55,000?"
    outside = []
    page.on("request", lambda r: r.url.startswith("http") and not r.url.startswith(origin) and outside.append(r.url))

    def offer(p: Wallet, start, amount, query="", height=844):
        p.page.set_viewport_size({"width": 390, "height": height})
        p.page.goto(p.url + "?start=" + start + query)
        p.see("Add your income to Login.gov, sealed")
        p.page.get_by_text("Hold to choose a person").wait_for(state="detached")
        p.page.evaluate("document.fonts.ready")
        p.see("2025 tax return · Joint")
        p.see(amount)
        p.page.wait_for_timeout(900)

    def seal(p: Wallet):
        p.tap("Seal and add to Login.gov")
        p.see("Checking seals")
        p.visible(p.page.get_by_text("Saved to wallet", exact=True)).wait_for(timeout=20000)
        p.see("The amount never leaves this device.")
        p.page.wait_for_timeout(900)

    def answers_left(p: Wallet):
        row = p.visible(p.page.get_by_text("Answers left", exact=True))
        return row.evaluate("el => el.parentElement.parentElement.lastElementChild.innerText.trim()")

    # Alone. Login.gov's signature is acted in the page, and nothing leaves it.
    for height in (844, 664):
        offer(w, "sealed", "$45,050", height=height)
        for text in ("Seal and add to Login.gov", "Not now"):
            w.in_view(text)
        w.step(f"the IRS app offers to seal, {height}", 400)
        seal(w)
        w.expect("the card is in the wallet", w.at("/income"), True)
        w.expect("the card prints no amount", page.get_by_text("$45,050").locator("visible=true").count(), 0)
        w.see("Sealed amount")
        w.expect("eight answers to give", answers_left(w), "8")
        w.in_view("Answer a question")
        w.step(f"sealed income saved, {height}", 500)

        w.tap("Answer a question", 600)
        w.see("Questions this wallet answers")
        w.see("2025 AGI under $55,000? Yes or no.")
        w.step(f"answer a question, {height}", 400)
        w.tap("Use the pool’s question", 500)
        w.see(question)
        w.see("Your wallet answers yes, with the tax year, your return type and proof it’s true.")
        w.see("1 of 8 answers")
        for text in ("Answer with a code", "Don’t answer"):
            w.in_view(text)
        w.step(f"the question before answering, {height}", 400)
        w.tap("Don’t answer", 700)
        w.expect("declining returns to the card", w.at("/income"), True)
        w.expect("declining uses no seal", answers_left(w), "8")

        w.tap("Answer a question", 600)
        w.tap("Use the pool’s question", 500)
        w.tap("Answer with a code")
        w.see("Show this code")
        w.see("Yes, under $55,000")
        page.wait_for_timeout(700)
        w.in_view("See what they see")
        expect(w.visible(page.get_by_label("QR code with your answer and its proof", exact=True))).to_be_in_viewport(ratio=1)
        answer = qr_read.read(code_squares(w, "QR code with your answer and its proof"))
        w.expect("the code is an answer", answer.startswith("LGP1:"), True)
        w.expect("the code holds no amount", "45050" in answer or b"45050" in sealed_verify.decode45(answer[5:]), False)
        w.step(f"the answer as a code, {height}", 400)
        w.tap("See what they see")
        w.in_view("Proof confirmed · signed by Login.gov", one_line=True)
        w.see("Checked without contacting the IRS or Login.gov.")
        for value in ("Yes, under $55,000", "Juniper Pool fee waiver", "2025 AGI under $55,000?", "Joint return"):
            w.expect(f"they see {value}", w.visible(page.get_by_text(value, exact=True)).count(), 1)
        w.expect("they see no amount", page.get_by_text("45,050").locator("visible=true").count(), 0)
        w.step(f"what the checker sees, {height}", 500)
        w.tap("Done", 700)
        w.expect("Done returns to the card", w.at("/income"), True)
        w.expect("one answer used one seal", answers_left(w), "7")

        w.tap("Done", 700)
        w.tap("Activity", 500)
        for text in ("2025 AGI under $55,000? Yes · Joint return", "Nothing shared", "2025 AGI · Joint return · amount not shared"):
            w.see(text)
        w.expect("Activity keeps no amount", page.get_by_text("45,050").locator("visible=true").count(), 0)
        w.step(f"sealed income in Activity, {height}", 400)
        w.home(500)

    # Each answer uses a seal. When they are gone the card offers to seal again, and that puts eight back.
    w.card("income")
    w.see("Income proof")
    for left in range(7, 0, -1):
        w.expect("answers left", answers_left(w), str(left))
        w.tap("Answer a question", 500)
        w.tap("Use the pool’s question", 400)
        w.tap("Answer with a code")
        w.see("Show this code")
        w.tap("Done", 600)
    w.see("Used up")
    w.expect("no answer without a seal", page.get_by_text("Answer a question", exact=True).locator("visible=true").count(), 0)
    w.step("every seal used", 400)
    w.tap("Seal it again", 600)
    w.see("Add your income to Login.gov, sealed")
    seal(w)
    w.expect("sealing again gives eight more", answers_left(w), "8")

    # The same flow for a fact from each other agency. Each has its own page, its own question and its own words,
    # and none has a card: it is kept under Share. The figure is on the agency's page and nowhere after it.
    for start, heading, figure, title, stays, program, asks, words, source, logged in AGENCIES:
        for height in (844, 664):
            page.set_viewport_size({"width": 390, "height": height})
            page.goto(w.url + "?start=" + start)
            w.see(heading)
            page.get_by_text("Hold to choose a person").wait_for(state="detached")
            w.see(figure)
            for text in ("Seal and add to Login.gov", "Not now"):
                w.in_view(text)
            page.wait_for_timeout(900)
            w.step(f"{start}: the agency offers to seal, {height}", 400)
            w.tap("Seal and add to Login.gov")
            w.visible(page.get_by_text("Saved to wallet", exact=True)).wait_for(timeout=20000)
            w.see(stays)
            w.expect(f"{start}: kept at its own screen", w.at("/sealed-fact"), True)
            w.expect(f"{start}: the figure is not on the wallet's screen", page.get_by_text(figure, exact=True).locator("visible=true").count(), 0)
            w.expect(f"{start}: eight answers to give", answers_left(w), "8")
            w.in_view("Answer a question")
            page.wait_for_timeout(700)
            w.step(f"{start}: saved, {height}", 400)
            w.tap("Answer a question", 600)
            w.see(asks + " Yes or no.")
            w.tap("Use a listed question", 500)
            w.see(program)
            for text in ("Answer with a code", "Don’t answer"):
                w.in_view(text)
            w.step(f"{start}: the question, {height}", 400)
            w.tap("Answer with a code")
            w.see("Show this code")
            w.see(words)
            page.wait_for_timeout(700)
            w.in_view("See what they see")
            answer = qr_read.read(code_squares(w, "QR code with your answer and its proof"))
            w.expect(f"{start}: the code is an answer", answer.startswith("LGP1:"), True)
            w.step(f"{start}: the answer as a code, {height}", 400)
            w.tap("See what they see")
            w.in_view("Proof confirmed · signed by Login.gov", one_line=True)
            for value in (words, asks, source):
                w.expect(f"{start}: they see {value}", w.visible(page.get_by_text(value, exact=True)).count(), 1)
            w.expect(f"{start}: they see no figure", page.get_by_text(figure, exact=True).locator("visible=true").count(), 0)
            w.step(f"{start}: what the checker sees, {height}", 500)
            w.tap("Done", 700)
            w.expect(f"{start}: one answer used one seal", answers_left(w), "7")
            w.tap("Done", 700)
            w.section("Benefits", 500)
            w.see("Sealed proofs")
            w.see(title)
            w.step(f"{start}: listed under Benefits, {height}", 400)
            w.tap(title, 600)
            w.expect(f"{start}: Benefits opens it again", answers_left(w), "7")
            w.tap("Done", 700)
            w.tap("Activity", 500)
            w.see(logged)
            w.expect(f"{start}: Activity keeps no figure", page.get_by_text(figure, exact=True).locator("visible=true").count(), 0)
            w.step(f"{start}: in Activity, {height}", 400)
    w.expect("the page asked nothing of any other host", outside, [])

    # Together. A Login.gov service signs the seals, and a second device at the pool's desk asks and checks.
    env = {**os.environ, "IDP_PORT": "4180", "AGENCY_PORT": "4190", "IDP_FRONTEND": w.url, "IDP_ORIGINS": ""}
    mock = subprocess.Popen([node, os.path.join(os.path.dirname(BUILD), "idp-mock", "server.mjs")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    lens = Path(tempfile.mkdtemp(prefix="camera-")) / "camera.y4m"
    show_to_camera([[False] * 21 for _ in range(21)], lens)
    cameras = page.context.browser.browser_type.launch(args=[
        "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", f"--use-file-for-fake-video-capture={lens}",
    ])
    try:
        keys = None
        for _ in range(50):
            try:
                keys = json.load(urllib.request.urlopen(service + "/api/sealed_facts/keys", timeout=2))
                break
            except OSError:
                time.sleep(0.1)
        w.expect("the service lists its public keys", bool(keys and keys["keys"]), True)

        def device():
            context = cameras.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2 if w.shots else 1)
            context.grant_permissions(["camera"])
            held = Wallet(context.new_page(), w.url, None)
            held.asked = []
            held.page.on("request", lambda r: r.url.startswith(service) and held.asked.append((r.method, urlsplit(r.url).path, r.post_data)))
            return held

        def shot(p: Wallet, name):
            if w.shots:
                w.count += 1
                p.page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

        desk, person = device(), device()
        linked = "&seal=" + service

        desk.page.goto(w.url + "?start=checker" + linked)
        desk.see("Ask about income")
        desk.page.get_by_text("Hold to choose a person").wait_for(state="detached")
        desk.see("2025 AGI under $55,000? The answer is yes or no. You never see the amount.")
        desk.page.wait_for_timeout(900)
        desk.step("the desk asks", 300)
        shot(desk, "the desk asks")

        def ask_and_answer(start, amount, word):
            told = "Yes, under $55,000" if word == "yes" else "No, not under $55,000"
            asked = qr_read.read(code_squares(desk, "QR code with your question"))
            desk.expect("the desk's code is a question", asked.startswith("LGR1:"), True)
            show_to_camera(code_squares(desk, "QR code with your question"), lens)
            offer(person, start, amount, linked)
            person.asked.clear()
            seal(person)
            sent = person.asked[:]
            person.expect("sealing asks Login.gov for three things", [(method, path) for method, path, _ in sent], [
                ("GET", "/api/sealed_facts/keys"), ("POST", "/mock/sealing_token"), ("POST", "/api/sealed_facts/seals"),
            ])
            body = json.loads(sent[-1][2])
            person.expect("Login.gov is sent the fact, the year, the return type and the seals", sorted(body), ["fact", "seals", "status", "year"])
            person.expect("and what they say", [body["fact"], body["year"], body["status"], len(body["seals"])], ["agi", 2025, "joint", 8])
            person.expect("eight different seals", len({seal for seal in body["seals"] if re.fullmatch(r"[A-Za-z0-9_-]{44}", seal)}), 8)
            digits = amount.replace("$", "").replace(",", "")
            person.expect("no request carries the amount", [path for _, path, data in sent if digits in (data or "") or digits in path], [])
            person.step(f"sealed with Login.gov, {word}")
            shot(person, f"sealed with Login.gov {word}")

            person.tap("Answer a question", 600)
            person.tap("Scan their code")
            person.visible(person.page.get_by_text(question, exact=True)).wait_for(timeout=20000)
            person.see(f"Your wallet answers {word}, with the tax year, your return type and proof it’s true.")
            person.see("Asked by Juniper Pool")
            person.page.wait_for_timeout(900)
            person.step(f"the scanned question, answering {word}")
            shot(person, f"the scanned question {word}")
            person.tap("Answer with a code")
            person.see("Show this code")
            person.see(told)
            person.page.wait_for_timeout(700)
            shot(person, f"the answer to scan {word}")
            squares = code_squares(person, "QR code with your answer and its proof")
            answer = qr_read.read(squares)
            show_to_camera(squares, lens)

            desk.tap("Scan their answer")
            desk.visible(desk.page.get_by_text("Proof confirmed · signed by Login.gov", exact=True)).wait_for(timeout=20000)
            desk.see("Their answer")
            desk.in_view("Proof confirmed · signed by Login.gov", one_line=True)
            desk.expect(f"the desk is told {word}", desk.visible(desk.page.get_by_text(told, exact=True)).count(), 1)
            desk.expect("the desk is told the return type", desk.visible(desk.page.get_by_text("Joint return", exact=True)).count(), 1)
            desk.expect("the desk is shown no amount", desk.page.get_by_text(amount[1:]).locator("visible=true").count(), 0)
            desk.page.wait_for_timeout(900)
            desk.step(f"the desk is told {word}")
            shot(desk, f"the desk is told {word}")

            # The same squares, checked by a second program that shares no code with the app.
            second = sealed_verify.check(answer, asked, keys)
            day = second["iat"] if isinstance(second, dict) else None
            person.expect("an independent checker agrees", second, {
                "under": word == "yes", "yes": word == "yes", "fact": "agi", "verifier": "Juniper Pool", "purpose": "Juniper Pool fee waiver", "limit": 55000,
                "year": 2025, "status": "joint", "iat": day, "exp": day + 30 * 86400 if day is not None else None,
            })
            person.expect("the seal is dated by the day", day is not None and day % 86400 == 0 and 0 <= time.time() - day < 2 * 86400, True)
            person.expect("the answer holds no amount", digits.encode() in sealed_verify.decode45(answer[5:]), False)
            person.expect("answering asked Login.gov nothing more", len(person.asked), 3)
            return asked, answer

        first = ask_and_answer("sealed", "$45,050", "yes")

        # An answer is for one question. Shown again to the next question, it is refused.
        desk.tap("Ask someone else", 600)
        desk.see("Ask about income")
        again = qr_read.read(code_squares(desk, "QR code with your question"))
        desk.expect("the next question is a new one", again != first[0], True)
        desk.tap("Scan their answer")
        desk.visible(desk.page.get_by_text("Answer to another question", exact=True)).wait_for(timeout=20000)
        desk.see("Ask the person to scan your code and show a new one.")
        desk.expect("a replayed answer confirms nothing", desk.page.get_by_text("Proof confirmed").locator("visible=true").count(), 0)
        desk.page.wait_for_timeout(500)
        desk.step("a replayed answer is refused")
        shot(desk, "a replayed answer is refused")
        w.expect("the independent checker refuses the replay too", sealed_verify.check(first[1], again, keys), "mismatch")
        desk.tap("Ask someone else", 600)
        desk.see("Ask about income")

        # Someone over the limit gets a proof too, and it says no.
        ask_and_answer("sealed-over", "$72,410", "no")
        desk.expect("the desk asked Login.gov only for its public keys", [(method, path) for method, path, _ in desk.asked], [("GET", "/api/sealed_facts/keys")])

        # The desk can ask any listed question, and each agency's fact is sealed by its own app and checked the same way.
        for start, heading, figure, title, stays, program, asks, words, source, logged in AGENCIES:
            fact = FACT_OF[start]
            desk.page.goto(w.url + "?start=checker&ask=" + fact + linked)
            desk.see("Ask one question")
            desk.page.get_by_text("Hold to choose a person").wait_for(state="detached")
            desk.page.wait_for_timeout(900)
            asked = qr_read.read(code_squares(desk, "QR code with your question"))
            show_to_camera(code_squares(desk, "QR code with your question"), lens)
            desk.step(f"the desk asks about {fact}", 300)
            shot(desk, f"the desk asks about {fact}")
            person.page.goto(w.url + "?start=" + start + linked)
            person.see(heading)
            person.page.get_by_text("Hold to choose a person").wait_for(state="detached")
            person.asked.clear()
            person.tap("Seal and add to Login.gov")
            person.visible(person.page.get_by_text("Saved to wallet", exact=True)).wait_for(timeout=20000)
            body = json.loads(person.asked[-1][2])
            person.expect(f"{fact}: Login.gov is sent only the fact, the year, a status and the seals", [sorted(body), body["fact"], body["status"], len(body["seals"])], [["fact", "seals", "status", "year"], fact, "current", 8])
            person.expect(f"{fact}: the token is asked for by fact", json.loads(person.asked[1][2]), {"fact": fact})
            person.page.wait_for_timeout(700)
            person.tap("Answer a question", 600)
            person.tap("Scan their code")
            person.visible(person.page.get_by_text(program, exact=True)).wait_for(timeout=20000)
            person.page.wait_for_timeout(900)
            shot(person, f"the scanned question about {fact}")
            person.tap("Answer with a code")
            person.see(words)
            person.page.wait_for_timeout(700)
            squares = code_squares(person, "QR code with your answer and its proof")
            answer = qr_read.read(squares)
            show_to_camera(squares, lens)
            desk.tap("Scan their answer")
            desk.visible(desk.page.get_by_text("Proof confirmed · signed by Login.gov", exact=True)).wait_for(timeout=20000)
            desk.expect(f"{fact}: the desk is told {words}", desk.visible(desk.page.get_by_text(words, exact=True)).count(), 1)
            desk.expect(f"{fact}: the desk is shown no figure", desk.page.get_by_text(figure, exact=True).locator("visible=true").count(), 0)
            desk.page.wait_for_timeout(900)
            desk.step(f"the desk is told about {fact}")
            shot(desk, f"the desk is told about {fact}")
            second = sealed_verify.check(answer, asked, keys)
            person.expect(f"{fact}: an independent checker agrees", isinstance(second, dict) and [second["yes"], second["fact"], second["status"]], [True, fact, "current"])
            # An answer about one fact, shown to a question about another, is refused by both checkers.
            other = next(f for f in FACT_OF.values() if f != fact)
            desk.page.goto(w.url + "?start=checker&ask=" + other + linked)
            desk.see("Ask one question")
            desk.page.wait_for_timeout(900)
            elsewhere = qr_read.read(code_squares(desk, "QR code with your question"))
            person.expect(f"{fact}: no answer to a question about {other}", sealed_verify.check(answer, elsewhere, keys), "mismatch")
        desk.tap("Scan their answer")
        desk.visible(desk.page.get_by_text("Answer to another question", exact=True)).wait_for(timeout=20000)
        desk.step("an answer about another fact is refused")
        desk.page.goto(w.url + "?start=checker" + linked)
        desk.see("Ask about income")
        desk.tap("Ask something else", 500)
        desk.see("Choose a question")
        for start, heading, figure, title, stays, program, asks, words, source, logged in AGENCIES:
            desk.see(asks)
        desk.page.wait_for_timeout(600)
        desk.step("the desk chooses a question")
        shot(desk, "the desk chooses a question")
        desk.tap("VA rating 30% or more?", 600)
        desk.see("Ask one question")
        desk.see("VA rating 30% or more? The answer is yes or no. You never see the rating.")

        # With the service stopped nothing is added, and the desk says it cannot check.
        mock.terminate()
        mock.wait(timeout=5)
        for held in (person, desk):
            held.marks = len(held.errors), len(held.failed)
        offer(person, "sealed", "$45,050", linked, 664)
        person.tap("Seal and add to Login.gov")
        person.see("Login.gov didn’t answer")
        person.see("Nothing was added to the America app. You can try again.")
        person.in_view("Seal and add to Login.gov")
        person.step("Login.gov does not answer", 300)
        shot(person, "Login.gov does not answer")
        person.tap("Not now", 700)
        person.expect("no card was made", person.page.get_by_label(CARDS["income"], exact=False).locator("visible=true").count(), 0)
        desk.page.goto(w.url + "?start=checker" + linked)
        desk.see("Nothing answered at http://127.0.0.1:4180.")
        desk.see("Without Login.gov’s public keys this page can’t check an answer.")
        desk.step("the desk without Login.gov", 300)
        for held in (person, desk):
            del held.errors[held.marks[0]:], held.failed[held.marks[1]:]

        # A link can name a service on this computer only. Any other host is ignored, and the page says what it lacks.
        desk.page.goto(w.url + "?start=checker&seal=https://login.example")
        desk.see("it has no Login.gov service on this computer to get them from")
        desk.page.get_by_text("Hold to choose a person").wait_for(state="detached")
        desk.step("the desk with no service", 300)
        shot(desk, "the desk with no service")
        desk.expect("the desk asked no other host", [url for _, url in desk.failed if "login.example" in str(url)], [])
        for held in (person, desk):
            w.errors += held.errors
            w.failed += held.failed
    finally:
        cameras.close()
        if mock.poll() is None:
            mock.terminate()
            mock.wait(timeout=5)
        shutil.rmtree(lens.parent, ignore_errors=True)


AGENCIES = [
    ("sealed-va", "Add your rating to Login.gov, sealed", "40%", "Rating proof", "The rating never leaves this device.",
     "Is your VA disability rating 30% or more?", "VA rating 30% or more?", "Yes, 30% or more", "VA", "VA rating 30% or more? Yes"),
    ("sealed-medicare", "Add Part B to Login.gov, sealed", "Enrolled", "Medicare Part B proof", "Only a yes or no leaves this device.",
     "Are you enrolled in Medicare Part B?", "Enrolled in Medicare Part B?", "Yes, enrolled in Part B", "Medicare", "Enrolled in Medicare Part B? Yes"),
    ("sealed-utah", "Add your coverage to Login.gov, sealed", "Covered", "Utah Medicaid proof", "Only a yes or no leaves this device.",
     "Are you covered by Utah Medicaid?", "Covered by Utah Medicaid?", "Yes, covered by Medicaid", "Utah DWS", "Covered by Utah Medicaid? Yes"),
    ("sealed-ssa", "Add your earnings to Login.gov, sealed", "$46,250", "Earnings proof", "The amount never leaves this device.",
     "Were your 2025 earnings on record at Social Security under $60,000?", "2025 earnings under $60,000?", "Yes, under $60,000", "SSA", "2025 earnings under $60,000? Yes"),
]
FACT_OF = {"sealed-va": "va_rating", "sealed-medicare": "medicare_b", "sealed-utah": "medicaid_ut", "sealed-ssa": "ssa_earnings"}

RETURN_ALERT = "IRS: A return was filed in your name. Was this you?"
RETURN_DETAILS = ("$1,406", "$9,870", "0148", "5531", "2026 federal", "Quillfen", "Single", "Married")


def return_filed(w: Wallet):
    """A return arrives in Jordan’s name and the phone asks, before the IRS acts on it."""
    page = w.page

    def arrive(start, height=844):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + "?start=" + start)
        w.see("Hold to choose a person")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        w.see(RETURN_ALERT)

    def shown():
        """What is on top: the last screen that is not inert. The wallet stays mounted underneath."""
        return page.locator('[role="region"]:not([inert]), [role="tabpanel"]:not([inert])').last.inner_text()

    def button(name):
        return w.visible(page.get_by_role("button", name=name, exact=True))

    def sealed(where):
        w.expect(f"{where} gives nothing away", [text for text in RETURN_DETAILS if text in shown()], [])

    def question(start, height=844):
        arrive(start, height)
        banner = w.visible(page.get_by_label(RETURN_ALERT, exact=False)).inner_text()
        w.expect("the alert gives nothing away", [text for text in RETURN_DETAILS if text in banner], [])
        w.tap(RETURN_ALERT)
        w.see("Sealed until this phone unlocks it.")
        sealed("the locked screen")
        w.expect("no answer before the face check", [button("Yes, I filed this").count(), button("No, this wasn’t me").count()], [0, 0])
        w.expect("the address holds nothing", page.url.split("prototype")[1].split("?")[0], "/america/return-filed")
        w.see("2026 federal tax return")

    def activity():
        w.tap("Activity")
        return [w.visible(page.get_by_text(text, exact=True)).count() for text in ("You said you filed it", "You said it wasn’t you")]

    for height in (844, 664):
        for start, line in (("return", "Everything here matches your wallet."), ("return-stolen", "Three things here don’t match your wallet.")):
            question(start, height)
            w.in_view(line)
            for name in ("Yes, I filed this", "No, this wasn’t me"):
                expect(button(name)).to_be_in_viewport(ratio=1)
            if height == 844:
                w.in_view("Not sure? Close this. The return waits.", one_line=True)
            w.step(f"{start} at {height}", 800)
            w.visible(page.get_by_text("Silence is never a yes.")).scroll_into_view_if_needed()
            w.in_view("Silence is never a yes.")

    # Jordan’s own return: one tap, and it can still be taken back.
    question("return")
    for text in ("Tax preparer app", "$1,406 to Chase", "Checking •••• 0148", "Married filing jointly", "With Alex Rivera"):
        w.see(text)
    w.tap("Yes, I filed this", wait=600)
    w.see("Return confirmed")
    w.see("Yes, on Alex’s phone · today")
    w.step("return confirmed", 800)
    w.tap("This wasn’t me after all", wait=600)
    w.see("Before you stop it")
    w.see("Alex Rivera said yes to this return")
    w.see("Tax preparer app has your records")
    w.tap_label("Back", 600)
    w.see("Return confirmed")
    w.tap("Done", wait=600)
    w.section("Benefits", 500)
    w.see("You said you filed it. The IRS is processing it.")
    w.expect("the preparer is not asking again", w.visible(page.get_by_text("Asks for records to file your return.")).count(), 0)
    w.expect("only the yes is logged", activity(), [1, 0])
    w.expect("the preparer’s access is listed", w.held("End sharing with Tax preparer app"), True)
    w.open("2026 federal tax return", wait=600)
    w.see("Return confirmed")
    w.tap("This wasn’t me after all", wait=600)
    w.tap("Stop this return", wait=800)
    w.see("Return stopped")
    w.expect("nothing follows a no", button("Yes, I filed this").count(), 0)
    w.tap("Done", wait=600)
    w.expect("the yes and the no are both logged", activity(), [1, 1])

    # A return that doesn’t match: one habitual tap, or a double tap, confirms nothing.
    question("return-stolen")
    for text in ("Quillfen Tax Online", "Not an app you’ve shared anything with", "$9,870 to a new account", "Prepaid card •••• 5531", "Not one of the accounts in your wallet", "Your marriage record names Alex Rivera"):
        w.see(text)
    button("Yes, I filed this").dblclick()
    page.wait_for_timeout(500)
    w.in_view("Three things don’t match. Tap again if it’s yours.", one_line=True)
    w.expect("a double tap confirms nothing", w.visible(page.get_by_text("Return confirmed")).count(), 0)
    w.step("a second tap is asked for", 800)
    w.tap("No, this wasn’t me", wait=600)
    w.see("Nothing is stopped until you tap below.")
    w.expect("no doubts to raise", w.visible(page.get_by_text("Before you stop it")).count(), 0)
    w.step("stop this return", 800)
    w.tap_label("Back", 600)
    w.expect("leaving disarms the yes", button("Yes, I filed this").count(), 1)
    w.tap("Yes, I filed this", wait=900)
    w.tap("Yes, pay $9,870 to •••• 5531", wait=600)
    w.see("Return confirmed")
    w.tap("This wasn’t me after all", wait=600)
    w.tap("Stop this return", wait=800)
    w.see("Opened today · case •••• 2291")
    w.step("return stopped", 800)
    w.tap("Done", wait=600)
    w.section("Benefits", 500)
    w.see("You said it wasn’t you. Stopped.")

    # Closing answers nothing. The question waits in three places, and the preparer is asked for no PIN.
    question("return-stolen")
    w.tap_label("Close", 600)
    w.landed()
    w.tap("Did you file this?", wait=400)
    w.see("2026 federal tax return")
    w.tap_label("Close", 600)
    w.expect("closing logs nothing", activity(), [0, 0])
    w.section("Benefits", 500)
    w.see("A tax return in your name")
    w.see("Filed today. The IRS is waiting for your answer.")
    sealed("Benefits")
    w.open("Tax preparer app", wait=600)
    w.see("No IP PIN. Your phone asks when a return arrives.")
    w.expect("no PIN is asked for", "PIN" in shown().replace("No IP PIN", ""), False)
    w.see("Approve 2 items")
    w.tap_label("Close", 600)
    w.home()
    w.tap_label("Account and settings", 500)
    w.visible(page.get_by_role("button", name=re.compile("^Messages"))).click()
    w.see("A return was filed in your name. Was this you?")
    sealed("the inbox")
    w.tap("A return was filed in your name. Was this you?", wait=600)
    w.see("2026 federal tax return")

    # By its address, the stop screen shows nothing and stops nothing before the face check.
    def address(path):
        page.evaluate("""path => {
            history.pushState({}, '', new URL(path, location.href).href);
            dispatchEvent(new PopStateEvent('popstate', {state: {}}));
        }""", path)

    arrive("return")
    address("return-stop")
    w.see("Sealed until this phone unlocks it.")
    w.expect("nothing to stop before the face check", button("Stop this return").count(), 0)
    w.see("2026 federal tax return")

    # A held key is one press, however long it lasts.
    question("return-stolen")
    button("Yes, I filed this").focus()
    page.keyboard.down("Enter")
    page.wait_for_timeout(1200)
    for _ in range(3):
        page.keyboard.down("Enter")
        page.wait_for_timeout(900)
    page.keyboard.up("Enter")
    w.see("Three things don’t match.")
    w.expect("a held key confirms nothing", w.visible(page.get_by_text("Return confirmed")).count(), 0)
    page.wait_for_timeout(900)
    page.keyboard.press("Enter")
    w.see("Return confirmed")

    # A screen reader presses with a click alone, and its second press still counts.
    question("return-stolen")
    button("Yes, I filed this").evaluate("el => el.click()")
    page.wait_for_timeout(900)
    button("Yes, pay $9,870 to •••• 5531").evaluate("el => el.click()")
    w.see("Return confirmed")

    # Ending the preparer’s access doesn’t rewrite what it had.
    arrive("return")
    w.tap_label("Dismiss notification", 400)
    w.tap("Activity")
    w.tap_label("End sharing with Tax preparer app", 900)
    w.home()
    w.tap("Did you file this?")
    w.see("One thing here doesn’t match your wallet.")
    w.see("You ended sharing with it today")
    w.tap("No, this wasn’t me", wait=600)
    w.see("Tax preparer app had your records")

    # The wage mismatch on Account still raises the review’s own alert.
    arrive("return-stolen")
    w.tap_label("Dismiss notification", 400)
    w.tap_label("Account and settings", 500)
    w.tap("Start with a wage mismatch")
    w.see("Utah DWS: A review is due soon")
    w.expect("one alert at a time", w.visible(page.get_by_text(RETURN_ALERT)).count(), 0)


def flags(w: Wallet):
    """Merged ideas stay out of the wallet until a start or a link turns them on."""
    page = w.page
    shared = {"Your proofs": "Benefits", "Verify someone": "Forms"}

    def arrive(query, height=844):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + query)
        page.get_by_text("Hold to choose a person").wait_for(state="detached")

    def count(text):
        return w.visible(page.get_by_text(text, exact=True)).count()

    def offered():
        found = []
        for text, tab in shared.items():
            w.section(tab, 400)
            found += [text] * count(text)
        return found

    for query in ("?start=home", "?start=home&flags=wallet,nothing"):
        arrive(query)
        w.landed()
        w.expect("no scan button with the flags off", w.visible(page.get_by_role("button", name="Scan a request")).count(), 0)
        w.expect("the tabs offer no merged idea with the flags off", offered(), [])
    # A route is closed as well as unlisted: going to its address inside the running app does not open it.
    def go(path, query):
        arrive(query)
        w.landed()
        page.evaluate("""path => {
            history.pushState({}, '', new URL(path, location.href).href);
            dispatchEvent(new PopStateEvent('popstate', {state: {}}));
        }""", path)
        page.wait_for_timeout(700)
        return w.visible(page.get_by_text("Open a program to show one code.")).count()

    for path, name in (("proofs", "yourProofs"),):
        w.expect(f"/{path} opens with {name} on", go(path, f"?start=home&flags={name}"), 1)
        w.expect(f"/{path} is closed with {name} off", go(path, "?start=home"), 0)

    for name, text in (("yourProofs", "Your proofs"), ("verifySomeone", "Verify someone")):
        arrive(f"?start=home&flags={name}")
        w.expect(f"{name} turns on its own row and no other", offered(), [text])

    for height in (844, 664):
        arrive("?start=home&flags=all", height)
        w.landed()
        expect(page.get_by_role("button", name="Scan a request")).to_be_in_viewport(ratio=1)
        w.step(f"everything on at {height}", 1500)
        w.expect("everything on lists every idea", offered(), list(shared))
        w.step(f"Forms with everything on at {height}", 800)

    # The typeface is a flag like the rest: the phone's own font unless a link or the serif start asks for America's.
    def face(query):
        arrive(query)
        w.landed()
        title = w.visible(page.get_by_role("heading", name="Hello, Jordan", exact=True))
        expect(title).to_have_count(1)
        return title.evaluate("e => getComputedStyle(e).fontFamily")

    plain = face("?start=home")
    w.expect("America prints in the phone's own font with the flags off", [plain.startswith("system-ui"), "Newsreader" in plain], [True, False])
    for query in ("?start=home&flags=americaFont", "?start=serif"):
        w.expect(f"the serif is on at {query}", face(query), "NewsreaderDisplay")
        page.wait_for_function("document.fonts.check('34px NewsreaderDisplay')")
    w.step("America in its serif", 600)

    def heading(path, query, text):
        go(path, query)
        return count(text)

    w.expect("/tax asks for the PIN with returnAlert off", heading("tax", "?start=home", "Identity protection PIN"), 1)
    w.expect("/tax asks for no PIN with returnAlert on", heading("tax", "?start=home&flags=returnAlert", "Identity protection PIN"), 0)
    w.see("No IP PIN. Your phone asks when a return arrives.")
    # With the flag on but no return, the route opens and sends you to Benefits. With it off there is no route to open.
    go("return-filed", "?start=home&flags=returnAlert")
    w.expect("/return-filed opens with returnAlert on", w.at("/support"), True)
    go("return-filed", "?start=home")
    w.expect("/return-filed is closed with returnAlert off", w.at("/support"), False)
    arrive("?start=home&flags=returnAlert")
    w.landed()
    page.wait_for_timeout(1900)
    w.expect("the flag alone files no return", [w.held("Dismiss notification"), count("Did you file this?")], [False, 0])
    w.section("Benefits", 400)
    w.expect("the flag alone adds no return", count("A tax return in your name"), 0)

    # Answering a sign-in on a computer is Login’s. With the idea on and nothing asked, its screen says so and leads back.
    go("approve", "?start=verified&flags=computerSignIn")
    w.expect("/approve opens with computerSignIn on", count("Nothing to answer"), 1)
    w.tap_label("Done")
    w.landed()
    go("approve", "?start=verified")
    w.expect("/approve is closed with computerSignIn off", count("Nothing to answer"), 0)
    for query in ("?start=verified", "?start=verified&flags=computerSignIn"):
        arrive(query)
        w.landed()
        w.expect(f"no computer beside the phone at {query}", [w.shell.locator("#computer").is_visible(), w.shell.evaluate("document.documentElement.className")], [False, ""])
        w.expect(f"no request waits at {query}", w.visible(page.get_by_role("button", name="Answer the sign-in request")).count(), 0)

    arrive("?start=home&flags=federalCards")
    w.card("employee")
    w.see("Your PIV card was read on December 10")
    arrive("?start=home")
    w.card("employee")
    w.see("Checked with your agency today")

    # Choosing a person keeps what the link turned on, and drops what the last start turned on.
    arrive("?start=ask-senior&flags=yourProofs")
    w.see("65 or older")
    w.tap_label("Close", 500)
    w.tap_label("Account and settings")
    w.tap("Choose a person")
    w.visible(page.get_by_role("button", name=re.compile(r"^Already signed in\. "))).click()
    w.landed()
    w.expect("the link’s idea stays and the last start’s is gone", offered(), ["Your proofs"])


def api(w: Wallet):
    page = w.page
    node = shutil.which("node") or sys.exit("The sign-in screens are checked against idp-mock, which needs node on the PATH.")
    agency = "http://127.0.0.1:4190/"
    env = {**os.environ, "IDP_PORT": "4180", "AGENCY_PORT": "4190", "IDP_FRONTEND": w.url, "IDP_ORIGINS": ""}
    mock = subprocess.Popen([node, os.path.join(os.path.dirname(BUILD), "idp-mock", "server.mjs")], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def step(name, settle=300):
        page.wait_for_timeout(settle if w.shots else 100)
        unnamed = page.locator('[role="button"], [role="switch"], input').evaluate_all(
            "items => items.filter(item => !item.ariaLabel?.trim() && !item.textContent.trim()).length"
        )
        w.expect(f"{name} has named controls", unnamed, 0)
        page.evaluate("window.__sfx && window.__sfx.splice(0)")
        print(f"{name:34s} -", flush=True)
        if w.shots:
            w.count += 1
            page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

    def fill(label, text):
        w.visible(page.get_by_label(label, exact=True)).fill(text)

    def press(label):
        w.tap_label(label, exact=True, wait=300)

    def refused(act):
        marks = len(w.errors), len(w.failed)
        act()
        page.wait_for_timeout(500)
        del w.errors[marks[0]:], w.failed[marks[1]:]

    def use_code():
        w.visible(page.get_by_text("Use code", exact=False)).click()
        page.wait_for_timeout(200)

    def arrive():
        w.see("Office of Trail Permits is using Login.gov to sign you in.")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.wait_for_timeout(600)

    jordan = "Fill in Jordan Rivera · authentication app"
    casey = "Fill in Casey Morgan · text message"
    try:
        page.wait_for_timeout(800)
        page.set_viewport_size({"width": 390, "height": 844})
        page.goto(w.url + "?start=api")
        w.see("Invented accounts in the mock")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")
        step("sign-in start", 900)
        w.tap("Sign in"); w.see("Forgot your password?"); step("sign in")
        fill("Email address", "jordan.rivera@example.com"); fill("Password", "not the password")
        refused(lambda: press("Sign in")); w.see("The email or password didn’t match."); step("wrong password")
        w.tap(jordan); press("Sign in"); w.see("Mock API inbox"); step("authentication app code")
        fill("Code from your authentication app", "000000")
        refused(lambda: press("Continue")); w.see("2 tries left"); step("wrong code")
        use_code(); press("Remember this browser"); press("Continue")
        w.see("This browser is remembered for 30 days"); step("signed in")
        w.tap("Manage your account"); w.see("Sign-in methods"); w.see("Benefits Desk"); w.see("1 remembered"); step("account")
        w.tap_label("Disconnect Benefits Desk"); w.see("Agencies you sign in to appear here")
        w.tap_label("Forget all remembered browsers"); w.see("Skip the second step for 30 days")
        w.tap_label("Change email address"); fill("New email address", "j.rivera@example.org"); w.tap("Send a code to the new address")
        w.see("Changing to j.rivera@example.org"); use_code(); w.tap("Confirm the new address"); w.see("Email changed"); step("account, email changed")
        press("Sign out"); w.see("Invented accounts in the mock")

        w.tap("Create an account"); fill("Email address", "sam.okafor@example.com"); press("Send the code")
        w.see("Check your email"); step("confirm email")
        use_code(); press("Continue"); w.see("Create a password")
        fill("New password", "short"); refused(lambda: press("Continue")); w.see("Use at least 12 characters.")
        fill("New password", "a long enough passphrase"); w.see("Long enough"); step("create password")
        press("Continue"); w.see("Add a second step"); step("choose a second step")
        w.tap("Backup codes"); w.see("Each works once. Keep them somewhere safe."); step("backup codes")
        w.tap("Choose another way"); w.tap("Authentication app"); w.see("Key to add to your app"); step("add an authentication app")
        use_code(); press("Continue"); w.see("Signed in on this device until you sign out."); step("account created")
        w.tap("Manage your account"); w.see("Not verified yet"); w.tap("Get new backup codes"); w.see("The old codes stopped working."); step("account, new backup codes")
        press("Sign out"); w.see("Invented accounts in the mock")

        w.tap("Reset a password"); w.tap("Fill in Casey Morgan"); press("Send the code"); w.see("Check your email"); use_code()
        press("Continue"); w.see("Choose a new password"); fill("New password", "paper lantern over water"); press("Continue")
        w.see("Other devices were signed out."); step("password reset")
        press("Sign in"); w.see("Forgot your password?")

        page.goto(agency); w.see("Reserve a backcountry permit"); step("agency entry")
        refused(lambda: w.tap("Try to start a sign-in from this page", wait=400)); w.see("Refused."); step("agency cannot take a password")
        w.tap("Continue with Login.gov"); arrive(); step("sign in for an agency")
        fill("Email address", "j.rivera@example.org"); fill("Password", "correct horse battery staple"); press("Sign in")
        w.see("Enter your code"); w.tap("Use a backup code instead"); w.see("Each code works once."); step("backup code")
        fill("Backup code", "quiet-harbor-7730"); press("Continue")
        w.see("Nothing is sent until you agree."); w.see("j.rivera@example.org"); step("consent")
        press("Agree and continue"); w.see("Next: back to Office of Trail Permits."); step("hand-off")
        press("Continue to Office of Trail Permits"); w.see("Permit reserved"); w.see("Signed in, not verified"); step("back at the agency")

        w.tap("Back to the start"); w.tap("Reserve a named permit (verified identity)"); arrive()
        w.tap(casey); press("Sign in"); w.see("Text message to +1 919-555-0117"); step("text message code")
        use_code(); press("Continue"); w.see("Office of Trail Permits needs a verified identity."); step("verify identity")
        w.tap("Read your passport’s chip"); w.see("A sample is read here."); step("verify, read a chip")
        w.tap_label("Read the sample chip", exact=True, wait=1500); w.see("Is this you?"); w.see("Ana Lima"); step("verify, review")
        press("Yes, continue"); w.see("Date of birth"); w.see("Nothing is sent until you agree."); step("consent with identity")
        press("Don’t share"); w.see("Nothing was shared"); step("declined")
        press("Continue to Office of Trail Permits"); w.see("No permit reserved"); step("agency told no")
        w.tap("Back to the start"); w.tap("Reserve a named permit (verified identity)"); arrive()
        w.tap(casey); press("Sign in"); w.see("Text message to +1 919-555-0117"); use_code(); press("Continue")
        w.see("Nothing is sent until you agree."); press("Agree and continue"); press("Continue to Office of Trail Permits")
        w.see("Permit reserved for Ana Lima"); w.see("Verified by Login.gov"); step("agency gets a verified person")

        mock.terminate(); mock.wait(timeout=5)
        page.set_viewport_size({"width": 390, "height": 664})
        marks = len(w.errors), len(w.failed)
        page.goto(w.url + "?start=api"); w.see("Nothing answered at http://127.0.0.1:4180."); w.see("node idp-mock/server.mjs")
        page.get_by_text("Hold to choose a person").wait_for(state="detached")
        del w.errors[marks[0]:], w.failed[marks[1]:]
        step("API not running", 900)
        page.set_viewport_size({"width": 390, "height": 844})
    finally:
        if mock.poll() is None:
            mock.terminate()
            mock.wait(timeout=5)


def three_apps(w: Wallet):
    """Login proves who you are, America is what you use it for, and the IRS stand-in talks to both. All of them keep running."""
    page, shell = w.page, w.shell
    tabs = lambda: page.get_by_role("tab").evaluate_all("els => els.filter(el => el.checkVisibility()).map(el => el.getAttribute('aria-label') || el.textContent.trim())")
    LOGIN, AMERICA = ["IDs", "Show", "Activity"], ["Home", "Benefits", "Forms", "Records", "Activity"]
    running = lambda: sorted(shell.locator(".app").evaluate_all("els => els.map(el => el.dataset.app)"))
    clip = shell.get_by_role("dialog", name="Login App Clip")

    def arrive(query, height=844):
        page.set_viewport_size({"width": 390, "height": height})
        page.goto(w.url + query)
        page.get_by_text("Hold to choose a person").wait_for(state="detached")

    def flow(title):
        shell.locator("#home").get_by_role("button", name=title).click()
        page.settled()

    def picture(name):
        print(name, flush=True)
        if w.shots:
            page.wait_for_timeout(700)
            w.count += 1
            page.screenshot(path=w.shots / f"{w.count:02d}-{name.replace(' ', '-')}.png")

    for height in (844, 664):
        # Opened plain, the prototype is a phone with three apps on it, and nothing is running yet.
        arrive("", height)
        w.expect("nothing runs before it is opened", running(), [])
        for app in ("IRS", "Login", "America"):
            expect(shell.locator("#icons").get_by_role("button", name=app, exact=True)).to_be_in_viewport(ratio=1)
        for row in shell.locator("#widget .flow").all():
            expect(row).to_be_in_viewport(ratio=1)
        picture(f"the home screen at {height}")

        # The first time, Login comes as an App Clip card over the app that asked, and Not now goes back to it.
        flow("Sign in to America with Login")
        w.see("Messages, benefits and forms from every agency, in one place.")
        w.expect("America shows nothing before sign-in", page.get_by_role("tab").count(), 0)
        w.tap_label("Continue with Login.gov")
        expect(clip).to_contain_text("Check your ID once for America")
        expect(clip).to_be_in_viewport(ratio=1)
        picture(f"the clip card over America at {height}")
        clip.get_by_role("button", name="Not now").click()
        w.expect("Not now leaves America open", page.front(), "america")
        w.tap_label("Continue with Login.gov")
        open_clip(w, "America")
        w.see("America gets your verified name, birth date and an identifier for your account.")
        w.go_back("america")
        w.see("Messages, benefits and forms from every agency, in one place.")
        w.expect("going back signs nobody in", page.get_by_role("tab").count(), 0)
        w.tap_label("Continue with Login.gov")
        w.tap("Use Utah digital identity")
        w.tap("Share with Login.gov")
        page.opened("america")
        w.landed()
        w.expect("America’s tabs", tabs(), AMERICA)
        w.expect("America holds no ID", [name for name in w.order() if name in IDS], [])
        w.step(f"signed in to America at {height}", 900)

        # Both kept running. Login has its own tabs and cards, and the sign-in in its history.
        w.app("login")
        w.expect("Login’s tabs", tabs(), LOGIN)
        w.expect("Login holds only IDs", [name for name in w.order() if name not in IDS], [])
        page.locator("#tab-Activity").click()
        w.see("Verified name and account identifier")
        shell.get_by_role("button", name="Home screen", exact=True).click()
        w.expect("the home bar shows the home screen", page.front(), None)
        w.expect("the apps keep running behind it", running(), ["america", "login"])
        w.app("america")
        w.expect("America is as it was left", tabs(), AMERICA)

        # A second app needs no ID check: the same Login, one look at the phone.
        w.app("irs")
        w.see("Sign in to your account")
        w.tap_label("Continue with Login.gov")
        page.opened("login")
        page.get_by_label("Face ID passed", exact=True).wait_for()
        account_home(w, "Jordan Rivera")
        w.expect("no clip once Login is here", clip.count(), 0)
        w.banner("Was this you?").click()
        page.opened("login")
        w.see("Was this you?")
        w.tap("No, sign them out")
        page.opened("irs")
        w.see("We signed them out")
        w.step(f"Login ends the IRS session at {height}", 500)

        # America asks the IRS app one question, and gets one signed answer.
        flow_start = "America asks the IRS"
        shell.get_by_role("button", name="Home screen", exact=True).click()
        flow(flow_start)
        w.see("Was your 2025 adjusted gross income under $55,000?")
        w.tap("Open IRS app")
        page.opened("irs")
        w.see("Send this answer to America?")
        w.expect("the way back says where from", shell.locator("#back").inner_text(), "◂ America")
        w.tap("Don’t send")
        page.opened("america")
        w.see("Nothing shared")
        w.tap("Review the request")
        w.tap("Open IRS app")
        page.opened("irs")
        w.step(f"the IRS app asks before answering at {height}", 500, marked=True)
        w.tap("Send with Face ID")
        page.opened("america")
        w.see("Saved to wallet")
        w.see("No, $55,000 or more")
        w.expect("the amount stays at the IRS", "83,400" in page.evaluate("document.body.innerText"), False)
        w.step(f"the IRS answer in America at {height}", 900)

        # The IRS reaches the person in America: a message that starts America, and a refund to place.
        shell.get_by_role("button", name="Home screen", exact=True).click()
        flow("The IRS reaches you in America")
        w.tap_label("Continue with Login.gov")
        account_home(w, "Jordan Rivera")
        w.expect("America is not running yet", "america" in running(), False)
        page.get_by_role("button", name=re.compile("Turn on")).click()
        w.banner("An update about your refund").wait_for(timeout=15000)
        w.expect("the banner gives no amount", "$" in w.banner("An update about your refund").inner_text(), False)
        picture(f"the IRS reaches America at {height}")
        w.banner("An update about your refund").click()
        page.opened("america")
        w.see("Your refund is ready to claim")
        w.tap("Choose an account")
        w.tap("Wells Fargo")
        w.tap("Approve $1,284 to •••• 0726", wait=5000)
        w.app("irs")
        w.expect("the IRS knows an account was chosen", page.get_by_role("button", name="Choose an account in America").count(), 0)
        w.see("Refund sent")
        w.step(f"the refund, seen from the IRS at {height}", 500)

        # A form is mostly filled in. It asks what no record can say, and nothing goes before the signature.
        arrive("?start=home", height)
        w.section("Forms")
        w.tap("Apply for VA health care")
        fits = w.see if height == 664 else lambda text: w.in_view(text, one_line=True)  # A short screen scrolls its hint.
        fits("2 questions are left for you.")
        w.in_view("68 Elkstone Dr, Ogden, UT 84403")
        w.expect("nothing on a form is typed", page.locator("input, textarea").count(), 0)
        expect(w.visible(page.get_by_role("button", name="Sign with Login"))).to_be_disabled()
        w.tap("Ogden clinic")
        w.tap("Not now")
        fits("Nothing is sent until you sign.")
        w.step(f"a form ready to sign at {height}", 500)
        w.tap("Sign with Login")
        w.see("Veterans Affairs has your form. Login confirmed it was you who signed it.")
        w.step(f"the form’s receipt at {height}", 900)
        w.tap("Done", wait=300)

        # VA answers in Messages. The banner opens the conversation after a face check.
        w.see("Veterans Affairs: We have your application")
        w.step(f"VA’s answer arrives at {height}", 700)
        w.tap("Veterans Affairs: We have your application")
        w.see("We have your health care application. While we review it, would you like your first visit by video or in person?")
        w.tap("By video")
        w.see("Thanks. If you’re enrolled, we’ll offer you video times first.")
        w.expect("a conversation has no text field", page.locator("input, textarea").count(), 0)
        w.step(f"a conversation at {height}", 700)
        w.tap_label("Back")
        w.section("Activity")
        w.see("Signed with Login · one time, today")
        w.app("login")
        page.locator("#tab-Activity").click()
        page.wait_for_timeout(300)
        w.expect("Login’s history has no forms in it", w.visible(page.get_by_text("Signed with Login · one time, today")).count(), 0)

    # On a desktop the three apps can be watched side by side.
    page.set_viewport_size({"width": 1600, "height": 900})
    page.goto(w.url + "?start=home&front=irs")
    shell.get_by_role("button", name="See every app at once").click()
    for app in ("irs", "login", "america"):
        shell.locator(f'.app.ready[data-app="{app}"]').wait_for(timeout=15000)
        w.expect(f"{app} has room", shell.locator(f'.app[data-app="{app}"]').bounding_box()["width"] >= 360, True)
    w.tap_label("Continue with Login.gov")
    account_home(w, "Jordan Rivera")
    picture("every app at once")
    shell.get_by_role("button", name="Back to one phone").click()
    w.expect("one phone again", shell.locator(".app.front").count(), 1)


def computer_sign_in(w: Wallet):
    """Signing in to the IRS on a computer, answered on the phone: an alert, a look, and the phone reads the code off that screen."""
    page, shell = w.page, w.shell
    site = shell.locator("#computer .site")
    ALERT = "Login now Is this you signing in to the IRS?"
    on_computer = lambda name: site.get_by_role("button", name=name)
    lying = lambda: shell.evaluate("document.documentElement.classList.contains('down')")
    count = lambda text: w.visible(page.get_by_text(text, exact=False)).count()
    alerts = lambda: shell.locator("#banners .banner").count()
    picture = lambda: site.locator("canvas").evaluate("c => c.toDataURL()")

    def arrive(height=844, width=390):
        page.set_viewport_size({"width": width, "height": height})
        page.goto(w.url + "?start=computer")
        shows("irs")

    def shows(view):
        expect(site).to_have_attribute("data-view", view)

    def ask():
        on_computer("Continue with Login.gov").click()
        shows("choose")
        on_computer("Approve on my phone").click()
        shows("wait")

    def pick_up():
        if lying():
            # An alert lies over the middle of the strip, so the tap goes on the handle above it.
            shell.get_by_role("button", name="Pick up the phone").click(position={"x": 195, "y": 14})
        w.expect("the phone is up", lying(), False)

    def put_down():
        if not lying():
            shell.get_by_role("button", name="Computer", exact=True).click()
        w.expect("the phone is down", lying(), True)

    def watch():
        """Notes, inside Login, whether anything about the request is on screen while the face check still is."""
        page.running("login").evaluate("""() => {
            window.__look = { faced: false, early: false };
            const see = () => {
                if (!document.querySelector('[aria-label="Face ID"]')) return;
                window.__look.faced = true;
                if (/Safari on a Mac|Near Ogden/.test(document.body.innerText)) window.__look.early = true;
            };
            new MutationObserver(see).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
        }""")

    def opened():
        """The request opens after a look at the phone, and says where the sign-in is."""
        w.see("Is this you signing in?")
        w.expect("the phone checks a face first, and shows nothing about the sign-in until it has", page.evaluate("window.__look"), {"faced": True, "early": False})
        for text in ("Someone is signing in to the IRS with your Login.gov account.", "IRS Individual Online Account", "Safari on a Mac", "Near Ogden, UT", "Say yes only if you are at that computer now."):
            w.in_view(text)
        for name in ("Yes, scan the code on its screen", "No, it’s not me"):
            expect(w.visible(page.get_by_role("button", name=name))).to_be_in_viewport(ratio=1)

    def open_alert():
        shell.locator('.app.ready[data-app="login"]').wait_for(state="attached")
        watch()
        expect(w.banner(ALERT)).to_be_in_viewport(ratio=1)
        w.banner(ALERT).click()
        page.opened("login")
        w.expect("an alert that was opened is gone", alerts(), 0)
        opened()

    def scan():
        # Looking at the phone and reading the request sign nothing in. The code has to come off the computer’s screen.
        shows("wait")
        w.tap_label("Yes, scan the code on its screen")
        w.see("Browser harness: the camera is acted.")
        shows("in")
        w.see("You’re signed in on your computer")
        w.expect("the acted camera opens no real one", page.evaluate("window.__camera.calls"), 0)

    for height in (844, 664):
        # The start puts a computer beside the phone. On a small screen the phone lies along the bottom until it is needed.
        arrive(height)
        w.expect("the phone is on its home screen and no app is running", [page.front(), shell.locator(".app").count()], [None, 0])
        w.expect("the phone lies under the computer", lying(), True)
        expect(site.get_by_role("heading", name="Sign in to your account")).to_be_in_viewport(ratio=1)
        expect(on_computer("Continue with Login.gov")).to_be_in_viewport(ratio=1)
        expect(shell.locator("#computer .address")).to_have_text("irs.gov")
        expect(site.get_by_text("Design concept. Not IRS.gov or Login.gov. Sample data.")).to_be_visible()
        w.expect("nothing is typed on the computer", shell.locator("#computer input, #computer textarea").count(), 0)
        # With the phone down, the keyboard reaches the way to pick it up and nothing under it.
        on_computer("Continue with Login.gov").focus()
        shell.keyboard.press("Tab")
        w.expect("after the computer, the keyboard picks up the phone", shell.evaluate("document.activeElement.id"), "lift")
        shell.keyboard.press("Tab")
        w.expect("nothing on a phone that is lying down takes the keyboard", shell.evaluate("!!document.activeElement.closest('#apps, #home, #bar')"), False)

        on_computer("Continue with Login.gov").click()
        shows("choose")
        expect(shell.locator("#computer .address")).to_have_text("secure.login.gov")
        expect(site.get_by_text("Jordan Rivera")).to_be_visible()
        expect(site.get_by_text("Design concept. Not IRS.gov or Login.gov. Sample data.")).to_be_visible()
        for name in ("Approve on my phone", "Use a passkey on this computer"):
            expect(on_computer(name)).to_be_in_viewport(ratio=1)
        on_computer("Approve on my phone").click()
        shows("wait")
        expect(site.get_by_text("We sent a request to the Login app on your phone.")).to_be_visible()
        expect(site.get_by_role("img", name="A code for the Login app to read")).to_be_visible()
        first = picture()
        # Login was told quietly, as a push would tell it. It is not opened, and the alert is the phone’s.
        w.expect("the alert opens no app by itself", page.front(), None)
        open_alert()
        w.expect("the phone was picked up", lying(), False)
        w.step(f"the request at {height}", 500)
        scan()
        expect(site.get_by_role("heading", name="Welcome, Jordan Rivera")).to_be_visible()
        expect(site.get_by_text(re.compile(r"^Approved on your phone at \d"))).to_be_visible()
        w.step(f"approved on the phone at {height}", 500)
        # The phone is put down by itself, so the computer shows what happened.
        shell.wait_for_function("document.documentElement.classList.contains('down')")
        page.wait_for_timeout(600)
        expect(site.get_by_role("heading", name="Welcome, Jordan Rivera")).to_be_in_viewport(ratio=1)
        if w.shots:
            w.count += 1
            page.screenshot(path=w.shots / f"{w.count:02d}-the-computer-signed-in-at-{height}.png")

        # The session is in Login’s Activity, with the browser it is in, and it can be ended from the phone.
        pick_up()
        w.tap_label("Done")
        w.landed()
        w.see("Just Face ID. No password, no code.")
        page.locator("#tab-Activity").click()
        for text in ("You approved it on this phone", "Safari on a Mac · approved on this phone"):
            w.see(text)
        w.step(f"the computer’s session in Activity at {height}", 500)
        w.tap_label("End session on Safari on a Mac")
        w.see("Ended in Activity at")
        shows("irs")
        expect(site.get_by_text("Signed out from your phone")).to_be_visible()
        expect(site.get_by_text("This session was ended in the Login app.")).to_be_visible()
        w.expect("an ended session offers no End", page.get_by_role("button", name="End session on Safari on a Mac").count(), 0)

        # A second sign-in gets a code of its own.
        shell.wait_for_function("document.documentElement.classList.contains('down')")
        ask()
        w.expect("each request has its own code", picture() != first, True)
        on_computer("Cancel").click()
        shows("irs")

    # No stops it. Nothing is shared, the computer says so, and no session starts.
    arrive()
    ask()
    open_alert()
    w.tap_label("No, it’s not me")
    w.see("Sign-in stopped")
    w.see("That browser was not signed in, and nothing was shared.")
    shows("stopped")
    expect(site.get_by_text("You answered No on your phone, so this browser was not signed in.")).to_be_visible()
    w.step("a sign-in stopped from the phone", 500)
    w.tap_label("Done")
    w.landed()
    page.locator("#tab-Activity").click()
    w.see("You said it wasn’t you. Nothing shared")
    w.expect("a no starts no session", [count("You approved it on this phone"), page.get_by_role("button", name="End session on Safari on a Mac").count()], [0, 0])
    put_down()
    on_computer("Back to the IRS").click()
    shows("irs")

    # An alert can be sent again, a few times. The same alert is not stacked, and a missed one leaves the request in Login.
    arrive()
    ask()
    again = on_computer("Send it again")
    for _ in range(2):
        again.click()
    expect(again).to_have_count(0)
    expect(site.get_by_text("No alert on your phone? Open Login there. The request is waiting in it.")).to_be_visible()
    w.expect("the same alert is shown once", alerts(), 1)
    shell.locator("#banners").get_by_role("button", name="Dismiss notification").click()
    pick_up()
    shell.locator('.app.ready[data-app="login"]').wait_for(state="attached")
    watch()
    w.app("login")
    w.see("Someone is signing in on a computer.")
    w.tap_label("Answer the sign-in request")
    opened()
    # Cancelling on the computer ends the request on the phone.
    put_down()
    on_computer("Cancel").click()
    shows("irs")
    pick_up()
    w.see("That request is over")
    w.step("a request cancelled on the computer", 400)
    w.tap_label("Done")
    w.see("Just Face ID. No password, no code.")
    w.expect("the request is gone from Login’s first screen", count("Answer the sign-in request"), 0)

    # After five alerts with no sign-in, no more are sent. The request still waits in Login, and answering it starts the count again.
    put_down()
    ask()
    again.click()
    expect(again).to_have_count(0)
    shell.locator("#banners").get_by_role("button", name="Dismiss notification").click()
    on_computer("Cancel").click()
    ask()
    expect(site.get_by_text("Open the Login app on your phone. The request is waiting in it.")).to_be_visible()
    expect(site.get_by_text("We have stopped sending alerts for now, because several went by with no sign-in.")).to_be_visible()
    w.expect("no alert after five with no sign-in", alerts(), 0)
    pick_up()
    w.see("Someone is signing in on a computer.")
    w.tap_label("Answer the sign-in request")
    w.see("Is this you signing in?")
    scan()
    shell.wait_for_function("document.documentElement.classList.contains('down')")
    # Signing out on the computer ends the session in Login too.
    on_computer("Sign out").click()
    shows("irs")
    expect(site.get_by_text("You’re signed out")).to_be_visible()
    ask()
    expect(w.banner(ALERT)).to_be_visible()
    on_computer("Cancel").click()
    pick_up()
    w.tap_label("Done")
    w.landed()
    page.locator("#tab-Activity").click()
    w.see("Signed out on the computer at")

    # The passkey on the computer is the other way in. It asks the phone nothing, and its session is in Login all the same.
    arrive()
    on_computer("Continue with Login.gov").click()
    on_computer("Use a passkey on this computer").click()
    shows("passkey")
    expect(site.get_by_text("Browser harness: the computer’s fingerprint check is acted.")).to_be_visible()
    on_computer("Continue with a fingerprint").click()
    shows("in")
    expect(site.get_by_text(re.compile(r"^With the passkey on this computer at \d"))).to_be_visible()
    w.expect("a passkey sign-in sends no alert", alerts(), 0)
    pick_up()
    w.app("login")
    w.landed()
    page.locator("#tab-Activity").click()
    w.see("Signed in with the passkey on that computer")
    w.step("a passkey session in Activity", 400)

    # On a wide screen the computer and the phone sit side by side, and the list of flows gives its place to the computer.
    arrive(800, 1280)
    for part in ("#computer .window", "#phone"):
        expect(shell.locator(part)).to_be_in_viewport(ratio=1)
    w.expect("the phone stays up beside the computer", lying(), False)
    w.expect("the flows give their place to the computer", shell.locator("#about").is_visible(), False)
    w.expect("the page does not scroll sideways", shell.evaluate("document.documentElement.scrollWidth <= innerWidth"), True)
    expect(shell.locator("#computer .small")).to_contain_text("Not an official Login.gov, IRS or GSA product.")
    ask()
    expect(site.get_by_role("img", name="A code for the Login app to read")).to_be_in_viewport(ratio=1)
    open_alert()
    scan()
    page.wait_for_timeout(1800)
    w.expect("beside the computer the phone is not put down", lying(), False)
    shell.get_by_role("button", name="All flows").click()
    w.expect("All flows takes the computer away", [shell.locator("#computer").is_visible(), shell.locator("#about").is_visible(), page.front()], [False, True, None])

    # A request lasts ten minutes. After that the code is no good, and both screens say so.
    page.clock.install()
    arrive()
    ask()
    open_alert()
    page.clock.fast_forward(600001)
    w.see("That request ran out")
    w.see("A request lasts 10 minutes. Start again on the computer.")
    shows("expired")
    expect(site.get_by_text("A code lasts 10 minutes and works once.")).to_be_visible()
    w.step("a request that ran out", 400)


CASES = {
    "apps": three_apps,
    "computer": computer_sign_in,
    "chip": chip_reader,
    "personas": personas,
    "renewal": renewal,
    "tow": tow,
    "preview": preview,
    "sessions": sessions,
    "shapes": shapes,
    "checkpoint": checkpoint,
    "border": border,
    "utah": utah,
    "trump": trump,
    "alternatives": alternatives,
    "pulls": pulls,
    "downloads": downloads,
    "approvals": approvals,
    "share": web_share,
    "exceptions": exceptions,
    "mismatch": mismatch_cases,
    "updates": update_cases,
    "scope": family_scope,
    "year": earnings_year,
    "demo": demo,
    "access": access_cases,
    "requests": request_cases,
    "family": family_cases,
    "navigation": navigation_cases,
    "short": short_cases,
    "keyboard": keyboard_cases,
    "arrange": arrange_cases,
    "touch": touch_cases,
    "recovery": recovery,
    "motion": reduced_motion,
    "proofs": proof_cases,
    "income": income,
    "readers": readers,
    "notices": notices,
    "api": api,
    "benefits": benefits,
    "no-text": no_text,
    "federal": federal,
    "need": need_cases,
    "verify": verify_people,
    "facts": fact_cases,
    "ready": ready_cases,
    "sealed": sealed,
    "return": return_filed,
    "flags": flags,
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", type=Path, help="folder to save a picture of each screen in")
    parser.add_argument("--case", choices=CASES, action="append", help="run a single walkthrough, repeatable")
    args = parser.parse_args()
    if not os.path.exists(os.path.join(BUILD, "index.html")):
        sys.exit(f"No web build at {BUILD}. Run `npm run export:web` first.")
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)

    with serve() as url, sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2 if args.shots else 1)
        page = context.new_page()
        wallet = Wallet(page, url, args.shots)
        try:
            for key in args.case or CASES:
                CASES[key](wallet)
        finally:
            browser.close()
            print("\nerrors:", wallet.errors or "none")
            print("failed requests:", wallet.failed or "none")
        if wallet.errors or wallet.failed:
            sys.exit(1)


if __name__ == "__main__":
    main()
