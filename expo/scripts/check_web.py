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
import os
import sys
import tempfile
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import Locator, Page, expect, sync_playwright

if __package__:
    from .serve_wallet import BUILD, wallet_server
else:
    from serve_wallet import BUILD, wallet_server


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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
        with running(ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root))) as origin:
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
}


class Wallet:
    def __init__(self, page: Page, url: str, shots: Path | None):
        self.page = page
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

    def start(self, height=844):
        self.page.set_viewport_size({"width": 390, "height": height})
        self.page.goto(self.url + "?start=verified")
        self.see("Verified person")
        self.page.evaluate("document.fonts.ready")
        self.page.wait_for_timeout(1800)

    @staticmethod
    def visible(locator: Locator):
        return locator.locator("visible=true").last

    def tap(self, text, wait=100):
        self.visible(self.page.get_by_text(text, exact=True)).click()
        self.page.wait_for_timeout(wait)

    def tap_label(self, label, wait=100, card=False, exact=False):
        locator = self.visible(self.page.get_by_label(label, exact=exact))
        locator.click(position={"x": 90, "y": 18} if card else None)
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
        self.tap_label(CARDS[name], card=True)

    def see(self, text):
        self.visible(self.page.get_by_text(text, exact=False)).wait_for()

    def in_view(self, text, one_line=False):
        label = self.visible(self.page.get_by_text(text))
        expect(label, f"{text} fits on screen").to_be_in_viewport(ratio=1)
        if one_line:
            lines = label.evaluate("""element => Math.round(
                element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight)
            )""")
            self.expect(f"{text} on one line", lines, 1)

    def step(self, name, settle=0):
        if settle and (self.shots or settle >= 700):
            self.page.wait_for_timeout(settle)
        self.see("Concept, sample data")
        copy = self.page.locator('[role="region"]:not([inert]), [role="tabpanel"]:not([inert])').evaluate_all(
            "els => els.map(el => el.innerText).join(' ').replaceAll('Concept, sample data', '').toLowerCase()"
        )
        extras = [term for term in ("sample", "simulated", "test key", "this demo", "prototype", "proposed") if term in copy]
        self.expect(f"{name} has only the concept mark", extras, [])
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
        tops = {name: self.box(label)["y"] for name, label in CARDS.items() if self.held(label)}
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
        return self.page.url.split("?")[0].rstrip("/").endswith("/prototype" + path)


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
    w.tap("Wallet")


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
    w.tap("Share")
    w.tap("Let someone act for you")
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
    w.tap("Wallet")
    w.see("2 acting for you")
    w.step("two distinct delegates restored")
    w.tap("Activity")
    grant = "End access for Alex Rivera"
    w.tap_label(grant, wait=0)
    w.tap("Undo", wait=400)
    w.expect("a fast Undo leaves the grant intact", w.held(grant), True)
    w.expect("ending and restoring does not collapse the row", w.box(grant)["height"], 44)
    w.tap("Wallet")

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
        w.tap("Wallet")
    w.step("copy reissued and ended again")


def request_cases(w: Wallet):
    page = w.page
    w.start()
    w.tap("Share")
    w.tap("Tax preparer app")
    w.tap_label("Close")
    w.expect("closing defers the request", w.held("Tax preparer app. Asks"), True)
    w.tap("Tax preparer app")
    w.tap("Decline")
    w.expect("declining clears the request", w.held("Tax preparer app. Asks"), False)
    w.tap("Car rental app")
    w.tap("Decline")
    w.tap("Trump Accounts")
    w.tap("Decline")
    w.see("No open requests")
    w.tap("Activity")
    w.expect("declines log no records", page.get_by_text("Nothing shared", exact=True).count(), 3)
    w.expect("declining grants no access", w.held("End sharing with Tax preparer app"), False)
    w.tap("Wallet")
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
    w.tap("Wallet")
    reset_refund(w, "$1,284")
    w.tap("Share")
    w.tap("Tax preparer app")
    w.tap_label("Share Wage statements, 2026")
    w.tap("Approve 4 items")
    w.see("Done")
    w.tap("Done", wait=1500)
    w.expect("Done does not pop the next screen", w.at("/share"), True)
    w.tap("Activity")
    w.see("AGI, IP PIN, dependents, wage statements")
    w.expect("the preparer is active", w.held("End sharing with Tax preparer app"), True)
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    w.tap("Share")
    w.tap("Airline app")
    w.tap("Decline")
    w.tap("Airline check-in")
    w.tap("Decline")
    w.see("No open requests")
    w.tap("Activity")
    w.expect("Casey declined both requests", page.get_by_text("Nothing shared", exact=True).count(), 2)
    w.expect("Jordan’s return is gone", w.held("End sharing with Tax preparer app"), False)
    w.tap("Wallet")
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
    w.tap("Share")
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

    w.tap("Share")
    w.tap("Show your federal ID")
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
    w.expect("federal ID returns to Share", w.at("/share"), True)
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
    w.step("proofs started from Share")
    w.tap("Wallet")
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
    w.tap("Share")
    w.tap("Show your CAC")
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
    w.tap("Wallet")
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
    w.tap("Share")
    w.tap("Show your parks pass")
    w.tap_label("Back")
    w.tap("Prove your age")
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
    w.tap("Share")
    w.tap("Trump Accounts")
    w.tap("Approve and claim")
    w.see("Done")
    w.tap("Done")
    w.expect("a request from Share returns there", w.at("/share"), True)
    w.tap("Let someone act for you")
    w.tap("Sam and Mia")
    w.tap_label("Mia Rivera, Trump Account")
    w.see("Mia’s account")
    w.tap("Done")
    w.tap_label("Back")
    w.expect("the children row returns to Delegates", w.at("/delegates"), True)
    w.tap_label("Back")
    w.tap("Wallet")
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
    w.tap_label("Account and settings")
    w.tap("Start this wallet over")
    w.see("Verified person")
    w.step("started over", 2000)
    w.expect("starting over restores the refund", w.held(f"Tax refund, IRS · {amount} · Claim"), True)
    w.tap("Activity")
    w.see("Active")
    w.expect("starting over removes the deposit", page.get_by_text("IRS tax refund", exact=True).count(), 0)
    w.tap("Wallet")


def demo(w: Wallet):
    prove_utah(w)
    irs(w)
    w.step("wallet opens")
    w.see("10 cards · 3 held for your children")
    order = w.order()
    w.expect("Jordan's cards", order, ["passport", "license", "family", "veteran", "employee", "refund"])
    refund(w, "Jordan Rivera", "$1,284", "Wells Fargo", "Savings", "•••• 0726")
    move_cards(w, order)
    disclosures(w)
    address_and_family(w)
    add_and_delegate(w, order)
    sharing(w)
    second_wallet(w, order)


def move_cards(w: Wallet, start):
    page = w.page
    w.drag(CARDS["family"], 12, 66)
    w.step("Family carried down")
    w.expect("after carrying Family down", w.order(), ["passport", "license", "veteran", "family", "employee", "refund"])
    w.drag(CARDS["family"], -8, -34)
    w.step("Family carried back")
    w.expect("after carrying Family back", w.order(), start)
    w.drag(CARDS["license"], 6, -34)
    w.step("license carried up one place")
    w.expect("after carrying the license up", w.order(), ["license", "passport", "family", "veteran", "employee", "refund"])
    w.expect("a card moved inside the pocket does not open", w.at(""), True)
    w.drag(CARDS["license"], 0, 60)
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
    w.tap_label("Verified person. Name Jordan Rivera")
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
    w.see("12 cards · 5 held for your children")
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
    w.see("13 cards")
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
    w.see("1 acting for you")
    w.step("wallet, one delegate", 500)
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
    w.tap("Share")
    w.see("Face to face")
    w.step("share tab", 500)
    w.tap("Tax preparer app")
    w.see("Wants records to prepare")
    w.step("tax request", 600)
    w.tap_label("Share Wage statements, 2026")
    w.see("Approve 4 items")
    w.tap_label("Share Wage statements, 2026")
    w.see("Approve 3 items")
    w.step("an optional record, on and off", 300)
    w.tap("Approve 3 items", wait=3400)
    w.see("No open requests")
    w.step("tax request approved", 600)
    w.tap("Your phone’s wallet")
    w.see("Also in Apple Wallet")
    w.see("Stays here. It holds your children’s cards.")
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
    w.see("AGI, IP PIN, dependents")
    w.see("Shown in person")
    w.see("Issued by Utah DLD")
    w.step("activity tab", 500)
    w.tap_label("End sharing with Apple Wallet")
    w.see("Removed from Apple Wallet")
    w.step("copy taken back", 300)
    w.tap("Undo")
    w.see("Issued by Utah DLD")
    w.step("undone", 600)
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
    w.tap("Wallet")


def second_wallet(w: Wallet, start):
    reset_refund(w, "$1,284")
    w.expect("Jordan’s starting order", w.order(), start)
    w.tap_label("Account and settings")
    w.see("Viewing as")
    w.tap("Casey Morgan")
    w.step("account, Casey chosen", 400)
    w.tap("Start unverified")
    prove_casey(w)
    irs(w)
    w.step("Casey's wallet", 2200)
    w.expect("Casey's cards", w.order(), ["passport", "license", "cac", "refund"])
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
    w.tap("Add a credential or relationship")
    w.tap("A child")
    w.tap("Agree and check records")
    w.see("Add Avery to Family")
    w.tap("Add Avery to Family")
    w.see("Avery is in your wallet")
    w.step("Casey adds a child", 1600)
    w.tap("Done")
    w.see("1 held for your child")
    w.step("Casey's wallet, with a Family card", 2200)
    w.expect("Casey now holds a Family card", w.order(), ["passport", "license", "cac", "refund", "family"])
    reset_refund(w, "$640")
    w.expect("Casey's cards after starting over", w.order(), ["passport", "license", "cac", "refund"])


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

    w.tap_label("Verified person. Name Jordan Rivera")
    w.tap_label("Add to your phone’s wallet")
    for wallet in ("Samsung Wallet", "Apple Wallet"):
        w.tap(wallet)
        w.see("GSA issued it today")
        w.see("Done")
    w.tap("Done")
    w.tap_label("Back")
    w.tap("Share")
    w.tap("Your phone’s wallet")
    w.see("Also in Apple and Samsung Wallet")
    w.tap_label("Verified person. Also in Apple and Samsung Wallet")
    w.tap("Google Wallet")
    w.see("Done")
    w.tap("Done")
    w.see("Also in Apple, Google and Samsung Wallet")
    w.tap_label("Back")
    w.tap("Wallet")
    w.tap_label("Verified person. Name Jordan Rivera")
    w.tap_label("View your phone wallet copies")
    w.expect("all three copies present", page.get_by_text("Added", exact=True).count(), 3)
    w.expect("no fourth copy offered", page.get_by_role("button", name="Add this card").count(), 0)
    w.tap("Done")
    w.tap_label("Back")
    w.tap("Share")
    w.tap("Your phone’s wallet")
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
    w.tap("Wallet")
    w.tap_label("Verified person. Name Jordan Rivera")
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
    w.tap_label("Back")
    w.expect("list returns to Veteran", w.at("/veteran"), True)
    w.tap_label("Back")
    w.step("phone wallets and the VA shortcut")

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
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap_label("Haptics")
    w.tap_label("Sound effects")
    w.tap_label("Close")
    w.expect("sound resumes", "toggleOn" in page.evaluate("window.__sfx"), True)
    w.tap("Share")
    w.tap("Let someone act for you")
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
    w.tap("Wallet")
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
    w.tap("Share")
    w.tap("Tax preparer app", wait=550)
    w.in_view("Apr 15, 2027")
    w.in_view("You can end access early", one_line=True)
    w.tap_label("Share Dependents")
    w.in_view("The preparer needs", one_line=True)
    w.tap_label("Close")
    w.tap("Wallet")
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
    w.expect("the densest pocket has seven cards", len(w.order()), 7)
    w.check_strips(40)
    w.in_view("Verified person")
    w.step("terms and seven cards at 664")
    w.page.set_viewport_size({"width": 390, "height": 844})
    w.page.wait_for_timeout(500)
    w.check_strips(44)
    w.in_view("Verified person")
    w.page.set_viewport_size({"width": 390, "height": 664})
    w.page.wait_for_timeout(500)
    w.tap_label("Account and settings", wait=600)
    w.in_view("Changes last until you close this wallet.", one_line=True)
    w.tap("Arrange cards", wait=600)
    w.in_view("Changes show up in your pocket right away.", one_line=True)
    w.tap_label("Move National parks pass up")
    w.in_view("National parks pass is now 6 of 7.", one_line=True)
    w.tap("Done")
    w.tap_label("Close", wait=700)
    w.expect("move the seventh card", w.order()[-2:], ["parks", "refund"])


def arrange_cases(w: Wallet):
    page = w.page
    w.start(664)
    initial = ["passport", "license", "family", "veteran", "employee", "refund"]
    w.tap_label("Account and settings", wait=600)
    w.in_view("Arrange cards")
    w.tap("Arrange cards")
    w.see("Use the arrows")
    w.expect("first card cannot go higher", page.get_by_role("button", name="Move U.S. Passport up", disabled=True).count(), 1)
    w.expect("last card cannot go lower", page.get_by_role("button", name="Move Tax refund down", disabled=True).count(), 1)

    def move(label):
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        w.expect("focus follows the card", page.evaluate("document.activeElement.ariaLabel"), label)

    up = "Move Tax refund up"
    page.get_by_role("button", name=up).focus()
    for _ in range(len(initial) - 1):
        move(up)
    w.see("Tax refund is now 1 of 6")
    w.expect("top reached", page.get_by_role("button", name=up, disabled=True).count(), 1)
    page.keyboard.press("Tab")
    move("Move Tax refund down")
    w.see("Tax refund is now 2 of 6")
    w.tap("Done")
    w.expect("arranging ends in Account", w.at("/account"), True)
    w.tap_label("Close", wait=650)
    w.expect("order in the pocket", w.order(), ["passport", "refund", "license", "family", "veteran", "employee"])
    w.tap_label("Account and settings")
    w.tap_label("Close")
    for _ in range(3):
        page.keyboard.press("Tab")
    w.expect("Tab follows the new order", page.evaluate("document.activeElement.ariaLabel").startswith(CARDS["refund"]), True)
    page.keyboard.press("Enter")
    w.see("Verified payee")
    w.tap_label("Back")
    w.step("moved without dragging")
    reset_refund(w, "$1,284")
    w.expect("reset restores Jordan’s order", w.order(), initial)

    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap("Arrange cards")
    w.expect("only Casey’s cards can move", page.get_by_role("button", name="Move ").count(), 8)
    w.tap_label("Move Common Access Card down")
    w.see("Common Access Card is now 4 of 4")
    w.tap_label("Back")
    w.tap_label("Close", wait=1650)
    w.expect("Casey’s changed order", w.order(), ["passport", "license", "refund", "cac"])
    reset_refund(w, "$640")
    w.expect("reset restores Casey’s order", w.order(), ["passport", "license", "cac", "refund"])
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
        initial = w.order()
        swipe(w.box(CARDS["family"])["y"] + 16, 59, cancel=True)
        w.expect("canceled drag keeps the order", w.order(), initial)
        swipe(w.box(CARDS["family"])["y"] + 16, 59)
        reordered = ["passport", "license", "veteran", "family", "employee", "refund"]
        w.expect("finger moves Family", w.order(), reordered)
        start = w.box(CARDS["refund"])["y"] + 16
        pocket = w.box(CARDS[initial[0]])["y"]
        swipe(start, pocket - 112 - start)
        w.expect("carried to the refund screen", w.at("/refund"), True)
        w.see("Where should it go?")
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
    path = w.url + "missing-screen?start=verified"
    w.page.route(path, lambda route: route.fulfill(path=Path(BUILD) / "index.html", content_type="text/html"), times=1)
    w.page.goto(path)
    w.see("Not here")
    w.step("unknown screen")
    w.tap("Back to the wallet")
    w.see("Verified person")
    w.expect("recovered at the wallet", w.at(""), True)
    w.expect("fresh claim after recovery", w.held("Tax refund, IRS · $1,284 · Claim"), True)


def reduced_motion(w: Wallet):
    page = w.page
    page.emulate_media(reduced_motion="reduce")
    try:
        page.goto(w.url + "?start=verified")
        w.see("Verified person")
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
        w.expect("one exposed screen", page.get_by_text("Concept, sample data", exact=True).locator("visible=true").count(), 1)

    selected("Wallet")
    press("Tab")
    focus("Wallet")
    press("ArrowRight")
    focus("Share")
    selected("Share")
    w.expect("no wallet behind Share", page.get_by_role("button", name="Account and settings").count(), 0)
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
    focus("Utah Medicaid review. Due December 31, 2026. Review and approve.")
    press("Shift+Tab")
    focus("Share")
    press("End")
    selected("Activity")
    press("Home")
    selected("Wallet")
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
    press("Tab")
    focus("Verified person. Name Jordan Rivera. Assurance IAL2. Issued by GSA. Valid through December 2031.")
    for name in ["passport", "license", "family", "veteran", "employee", "refund"]:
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


def sign_in(w: Wallet):
    page = w.page
    w.see("Sign in to your account")
    w.expect("no tax data before sign-in", page.get_by_text("Account balance", exact=True).count(), 0)
    w.expect("no cards before proof", w.order(), [])
    w.expect("no tabs before proof", page.get_by_role("tab").count(), 0)
    w.tap_label("Continue with Login.gov")
    w.see("Verify your identity")


def account_home(w: Wallet, name):
    page = w.page
    w.see("Welcome, " + name)
    w.see("Account Home")
    w.see("Total amount owed")
    w.see("$0.00")
    w.see("$640.00" if name == "Casey Morgan" else "$1,284.00")
    w.expect("no questions before IRS account", w.held("Use Utah digital identity"), False)
    w.expect("sign out available", w.held("Sign out"), True)
    w.expect("wallet tabs stay inside Login.gov", page.get_by_role("tab").count(), 0)
    w.expect("no name in link", name.split()[0] in page.url, False)


def open_wallet(w: Wallet, name):
    account_home(w, name)
    w.step(f"{name} at the IRS", 650)
    w.tap("Login.gov app")
    w.see("Verified person")
    w.see("Add a credential or relationship")
    w.step("wallet after verification", 1800)
    w.expect("return to Wallet", w.at(""), True)
    w.expect("one wallet navigation after verification", w.page.locator('[role="tablist"]').count(), 1)
    cards = ["passport", "license", "cac", "refund"] if name == "Casey Morgan" else ["passport", "license", "family", "veteran", "employee", "refund"]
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
    w.see("We ask only for what this sign-in needs.")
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
    w.expect("one IRS session", page.get_by_text("IRS online account", exact=True).count(), 1)
    w.expect("no ongoing share", w.held("End sharing with IRS online account"), False)
    w.expect("session can be ended", w.held("End session at IRS"), True)
    w.tap("Share")
    w.expect("no pending IRS request", w.held("IRS online account. Asks"), False)
    w.tap("Wallet")
    w.step("IRS sign-in recorded")


def utah(w: Wallet):
    page = w.page
    prove_utah(w, 664, review=True)
    irs(w)
    w.card("license")
    w.see("Utah issued this license. Only Utah can replace or revoke it. Your Utah digital identity stays in your phone’s wallet.")
    w.step("the license names its issuer", 300)
    w.tap_label("Back")
    w.tap_label("Verified person. Name Jordan Rivera")
    w.see("Utah’s signature checked · no selfie")
    w.step("the verified card says how", 300)
    w.tap_label("Back")
    w.tap_label("Account and settings")
    w.tap("Start unverified")
    sign_in(w)
    w.tap_label("Account and settings")
    w.tap("Open an already verified wallet")
    w.see("Verified person")
    w.expect("preset has no proof prompt", w.held("IRS online account"), False)
    w.step("return to a verified start", 900)
    for change, expected in [
        ("SubtleCrypto.prototype.verify = async () => false", "didn’t pass the check"),
        ("Object.defineProperty(crypto, 'subtle', {value: undefined})", "can’t check the signature"),
    ]:
        page.goto(w.url)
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
    page.goto(w.url)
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
            w.see("Signed in to IRS just now. Was this you?")
            w.step("Login.gov sign-in notification", 550)
            header_buttons = [page.get_by_role("button", name=label, exact=True) for label in ["Sign out", "Login.gov app"]]
            for button in header_buttons:
                expect(button).to_be_disabled()
            if answer == "End session":
                if casey:
                    dismiss = page.get_by_role("button", name="Dismiss notification")
                    dismiss.focus()
                    page.clock.fast_forward(12000)
                    expect(dismiss).to_be_focused()
                activate("Dismiss notification")
                for button in header_buttons:
                    expect(button).to_be_enabled()
                w.tap("View sign-in activity")
                w.see("Waiting for your confirmation")
                activate("Review sign-in")
                w.see("No, sign them out")
                w.tap_label("Close")
                w.tap("Login.gov app")
                w.tap("Activity")
                activate("End session at IRS")
                w.see("Ended in Activity")
                w.expect("session sign-out has no undo", w.held("Undo"), False)
                w.expect("no open session", w.held("End session at IRS"), False)
                w.expect("four distinct sign-ins", page.get_by_text("IRS online account", exact=True).count(), 4)
                w.step("IRS session ended later")
                w.tap("Open IRS")
                w.see("You’re signed out")
                continue
            activate("Login.gov now Signed in to IRS just now. Was this you?")
            w.see("Was this you?")
            w.in_view("Yes, it was me")
            w.in_view("No, sign them out")
            w.step("Login.gov sign-in question", 500)
            activate(answer)
            if answer.startswith("Yes"):
                account_home(w, name)
                w.expect("notification dismissed", w.held("Signed in to IRS just now."), False)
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
        w.see("Signed in to IRS just now. Was this you?")
        page.clock.fast_forward(12000)
        w.expect("idle notification clears", w.held("Signed in to IRS just now."), False)
        w.tap("View sign-in activity")
        w.see("Waiting for your confirmation")
        activate("Review sign-in")
        activate("No, sign them out")
        w.see("We signed them out")
        w.step("expired banner leaves the sign-in in Activity")
        w.tap("Login.gov app")
        w.tap_label("Account and settings")
        w.tap("Start this wallet over")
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
    page.goto(w.url)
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
            w.tap("Wallet")
            if title == "Without an SSN":
                w.tap_label(f"Verified person. Name {name}")
                w.see("Confirmed in agency review")
                w.expect("no SSN match implied", page.get_by_text("Matches Social Security").count(), 0)
                w.tap_label("Back")
                w.step("agency confirmation without SSN")


def at_checkpoint(w: Wallet, name, born):
    page = w.page
    w.tap("Share")
    w.tap("TSA checkpoint")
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
    w.expect("checkpoint returns to Share", w.at("/share"), True)
    w.tap("Activity")
    for method in ["QR", "Tap"]:
        expect(page.get_by_text(f"{method} · one check, today", exact=True)).to_have_count(1)
    w.expect("two presentations in personal history", page.get_by_role("tabpanel", name="Activity").get_by_text("TSA checkpoint", exact=True).count(), 2)
    w.expect("no ongoing checkpoint access", w.held("End sharing with TSA checkpoint"), False)
    w.step("no retained checkpoint access")
    w.tap("Wallet")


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
        w.tap("Share")
        w.tap("Coming home")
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
        w.expect("unfinished arrival returns to Share", w.at("/share"), True)
        w.tap("Activity")
        w.expect("no receipt on close", page.get_by_text("Mobile Passport Control · one arrival, today").count(), 0)
        w.tap("Wallet")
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
        w.tap("Share")
        w.tap("Coming home")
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
        w.tap("Wallet")
        w.tap_label("Account and settings")
        w.tap("Start this wallet over")
        w.tap("Share")
        w.tap("Coming home")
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
            check("person")
            order = w.order()
            for name in order:
                check(name, "pocket")
            w.check_strips(40 if h == 664 and len(order) == 7 else 44)
            expect(page.get_by_text("Concept, sample data", exact=True).last).to_be_in_viewport(ratio=1)
            w.in_view("Add a credential or relationship")

    def copy(name):
        w.tap_label("Add to your phone’s wallet")
        both(name)
        w.in_view("Samsung Wallet")
        w.in_view("Manage copies in Activity.")
        w.tap("Done")

    def documents(casey):
        pocket()
        w.tap_label("Verified person. Name")
        both("person")
        copy("person")
        w.tap_label("Back")
        for name in w.order():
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
    page = w.page
    root = w.url.split("/gsa/")[0] + "/?public-preview"
    bundle, = (Path(BUILD) / "_expo/static/js/web").glob("entry-*.js")
    with serve() as assets:
        index = (Path(BUILD) / "index.html").read_text().split('<script src="./_expo/')[0] + "</body></html>"
        index = index.replace("<head>", f'<head><base href="{assets}index.html">')
        page.route(root, lambda route: route.fulfill(content_type="text/html", body=index))
        page.route(assets + "assets/**", lambda route: route.fulfill(response=route.fetch(), headers={"Access-Control-Allow-Origin": "*"}))
        try:
            page.goto(root)
            page.add_script_tag(content=bundle.read_text())
            sign_in(w)
            page.evaluate("document.fonts.ready")
            w.tap("Use Utah digital identity")
            w.tap("Share with Login.gov")
            w.see("Utah’s signature verified")
            w.tap_label("Close")
            w.see("Verify your identity")
            w.expect("preview stays at its original link", page.url, root)
            w.step("inline preview with separate assets")
        finally:
            page.unroute(root)
            page.unroute(assets + "assets/**")


REVIEW_ALERT = "Login.gov now Utah DWS: your family’s Medicaid review is due December 31."


def open_review(w: Wallet, start, height=844):
    page = w.page
    page.set_viewport_size({"width": 390, "height": height})
    page.goto(w.url + "?start=" + start)
    w.see("Verified person")
    page.evaluate("document.fonts.ready")
    w.expect("the wallet opens with Jordan’s cards", w.order(), ["passport", "license", "family", "veteran", "employee", "refund"])
    w.see("Utah DWS: your family’s Medicaid review is due December 31.")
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
    w.tap("Share")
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
    w.tap("Wallet")
    w.expect("the coverage card is last in the pocket", w.order(), ["passport", "license", "family", "veteran", "employee", "refund", "medicaid"])
    w.expect("the card says renewed", w.held("Utah Medicaid, DWS · Renewed"), True)
    w.see("11 cards · 3 held for your children")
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
    w.tap("Share")
    w.see("Renewed through December 31, 2027.")
    w.expect("no review left to answer", w.held("Utah Medicaid review."), False)
    w.expect("nothing waiting on the Share tab", page.get_by_test_id("waiting").count(), 0)
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap("Start this wallet over")
    w.see("Verified person")
    w.see("Utah DWS: your family’s Medicaid review is due December 31.")
    w.expect("starting over removes the coverage card", w.order(), ["passport", "license", "family", "veteran", "employee", "refund"])
    w.tap_label("Dismiss notification")
    w.expect("a dismissed notification leaves", w.held(REVIEW_ALERT), False)
    w.expect("the review waits on the Share tab", page.get_by_test_id("waiting").count(), 1)
    review_log(w, None)
    w.tap("Share")
    w.see("Due December 31, 2026. Review and approve.")
    w.step("starting over restores the review", 500)
    w.tap("Wallet")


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
    w.tap("Share")
    w.see("DWS needs one thing by January 15, 2027.")
    w.tap("Utah Medicaid")
    w.expect("Share opens the coverage card", w.at("/medicaid"), True)
    w.tap("Done", wait=600)
    w.tap("Wallet")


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
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap("Start this wallet over")
    w.see("Verified person")
    w.tap_label(REVIEW_ALERT, wait=400)
    w.see("Utah wage records also list Snowbasin Resort: $2,180 paid July to September")
    w.tap_label("Close")
    w.start()
    page.wait_for_timeout(2600)
    w.expect("the plain verified start has no notification", w.held(REVIEW_ALERT), False)
    w.expect("the review still waits on the Share tab", page.get_by_test_id("waiting").count(), 1)
    w.tap_label("Account and settings")
    w.tap("Start with a wage mismatch")
    w.see("Verified person")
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
        "Using the Login.gov app is optional. Declining does not affect your coverage.",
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
    w.see("Using the Login.gov app is optional. If you don’t use it, your coverage is not affected.")
    w.see("1-866-435-7414 or 801-526-0950")
    w.tap("Done", wait=700)
    w.expect("Done returns to the wallet", w.at(""), True)
    w.expect("declining adds no coverage card", w.held(CARDS["medicaid"]), False)
    review_log(w, None, declined=1)
    w.expect("the decline shares nothing", page.locator("#panel-Activity").get_by_text("Nothing shared", exact=True).count(), 1)
    w.step("the decline in Activity", 500)
    w.tap("Share")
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
    w.tap("Wallet")


def review_another_way(w: Wallet):
    page = w.page
    for height in (844, 664):
        open_review(w, "renewal", height)
        w.in_view("Renew another way", one_line=True)
        w.tap("Renew another way")
        w.expect("another way opens the DWS page", w.at("/renewal-ways"), True)
        for line in (
            "Other ways to complete your review",
            "Using the Login.gov app is optional. If you don’t use it, your coverage is not affected.",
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
        w.tap("Share")
        w.see("Due December 31, 2026. Review and approve.")
        w.tap("Wallet")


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
    w.expect("nothing waits on Casey’s Share tab", page.get_by_test_id("waiting").count(), 0)
    w.expect("Casey’s cards", w.order(), ["passport", "license", "cac", "refund"])
    w.tap("Share")
    w.see("No reviews due")
    w.see("A state’s benefit review appears here.")
    w.expect("no Utah review for Casey", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.step("Casey has no review due", 500)
    w.tap("Activity")
    w.expect("no review in Casey’s Activity", page.get_by_text("Utah Medicaid review", exact=True).count(), 0)
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap("Start this wallet over")
    w.see("Verified person")
    w.tap("Share")
    w.see("No reviews due")
    w.tap("Wallet")
    page.goto(w.url + "?start=renewal")
    w.see("Utah DWS: your family’s Medicaid review is due December 31.")
    w.tap_label("Dismiss notification")
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close")
    page.wait_for_timeout(2600)
    w.expect("switching to Casey brings no notification", w.held(REVIEW_ALERT), False)
    w.tap("Share")
    w.see("No reviews due")
    w.tap("Wallet")
    w.tap_label("Account and settings")
    w.tap("Jordan Rivera")
    w.tap_label("Close")
    w.see("Utah DWS: your family’s Medicaid review is due December 31.")
    w.step("the review returns with Jordan", 500)
    prove_utah(w)
    page.wait_for_timeout(2600)
    w.expect("no notification after the IRS sign-in", w.held(REVIEW_ALERT), False)
    w.tap("Share")
    w.see("Due December 31, 2026. Review and approve.")
    w.tap("Utah Medicaid review")
    review_facts(w)
    w.tap_label("Close")
    w.tap("Wallet")


def renewal(w: Wallet):
    review_approve(w)
    review_correct(w)
    review_mismatch(w)
    review_decline(w)
    review_another_way(w)
    review_other_people(w)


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
        asset = (Path(BUILD) / path).resolve()
        assert asset.is_relative_to(Path(BUILD))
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
        page.wait_for_timeout(600)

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
        w.see("Concept, sample data")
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
            w.check_strips(40 if height == 664 else 44)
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
            w.tap("Wallet")
            w.tap("Add a credential or relationship")
            w.tap("Proof of income")
            answer("declined")
            w.see("Your earlier proof is unchanged")
            w.step(f"income decline {height}", 600)
            w.tap("Done", wait=1100)
            w.expect("decline keeps earlier card", w.order().count("income"), 1)
            w.tap("Activity")
            w.see("Nothing shared")
            w.tap("Wallet")
            w.tap("Add a credential or relationship")
            w.tap("A card from an agency")
            w.see("Add the pass")
            w.tap("Add the pass", wait=700)
            w.tap_label("Back", wait=1800)
            w.check_strips(40 if height == 664 else 44)
            w.tap("Share")
            w.tap("Your phone’s wallet")
            w.see("Your cards")
            w.expect("no phone copy of income", page.get_by_role("button", name="Income proof").count(), 0)
            w.tap_label("Back")
            w.tap("Utah Medicaid review")
            w.tap("Approve and renew")
            w.tap("See your coverage", wait=700)
            w.tap("Done", wait=500)
            w.tap("Wallet", wait=1900)
            w.expect("nine cards fit", len(w.order()), 9)
            w.check_strips(40 if height == 664 else 44)
            w.in_view("Verified person")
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
        w.see("Verified person")
        w.tap("Activity", wait=500)
        w.expect("activity route", urlsplit(page.url).path, "/activity")
        page.reload()
        w.see("Open IRS app")
        w.in_view("Concept, sample data")
        w.step("income fresh request", 500)


CASES = {
    "renewal": renewal,
    "preview": preview,
    "sessions": sessions,
    "shapes": shapes,
    "checkpoint": checkpoint,
    "border": border,
    "utah": utah,
    "alternatives": alternatives,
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
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2 if args.shots else 1)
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
