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

from playwright.sync_api import Locator, Page, expect, sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.normpath(os.path.join(HERE, "..", "..", "prototype"))


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve():
    with tempfile.TemporaryDirectory(prefix="wallet-") as root:
        os.mkdir(os.path.join(root, "gsa"))
        os.symlink(BUILD, os.path.join(root, "gsa", "prototype"))
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=root)) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                yield f"http://127.0.0.1:{server.server_port}/gsa/prototype/"
            finally:
                server.shutdown()
                thread.join()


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
    "license": "Driver’s license, State DMV",
    "family": "Family, ",
    "veteran": "Veteran, Department of Veterans Affairs",
    "employee": "Federal employee, Internal Revenue Service",
    "cac": "Common Access Card, Department of Defense",
    "refund": "Tax refund, IRS",
    "parks": "National parks pass, National Park Service",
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

    def start(self, height=844):
        self.page.set_viewport_size({"width": 390, "height": height})
        self.page.goto(self.url)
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
        w.see("The State DMV issued it today")
        w.tap("Done")
        w.tap_label("Back")
        w.tap("Activity")
        end = "End sharing with Apple Wallet for Driver’s license"
        w.expect("one active phone copy", page.get_by_label(end).count(), 1)
        w.tap_label(end, wait=400)
        w.expect("the active copy is gone", w.held(end), False)
        w.expect("each returned copy keeps its own history", page.get_by_text("Issued by the State DMV · ended today", exact=True).count(), i + 1)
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
    w.tap("Veterans Affairs")
    w.tap("Decline")
    w.see("No open requests")
    w.tap("Activity")
    w.see("Service record from Defense · Today")
    w.expect("declines log no records", page.get_by_text("Nothing shared", exact=True).count(), 4)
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
    w.tap("Department of Education")
    w.tap("Decline")
    w.see("No open requests")
    w.tap("Activity")
    w.see("Service record from Defense · Today")
    w.expect("Casey declined all requests", page.get_by_text("Nothing shared", exact=True).count(), 3)
    w.expect("Jordan’s return is gone", w.held("End sharing with Tax preparer app"), False)
    w.tap("Wallet")
    w.card("cac")
    w.see("Nothing shared.")
    w.expect("no second airline request", w.held("Share your traveler number"), False)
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
        w.see("This sample code doesn’t scan")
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
    w.see("03 / 2033")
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
    w.see("56 Sample Rd, Killeen")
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
    w.see("0000000000")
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
    w.start()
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
    w.see("They will see")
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
    w.tap_label("Sample code")
    w.step("code, renewed by hand", 500)
    w.tap("See what they see")
    w.see("Over 21 confirmed")
    w.see("Not sent: birth date")
    w.step("what the checker sees", 900)
    w.tap("In a browser")
    w.see("A preview in the checker’s browser")
    w.see("login.gov")
    w.step("the same in a browser", 400)
    w.tap("Done")
    w.expect("Done returns to the license", w.at("/license"), True)

    w.tap_label("Add to your phone’s wallet")
    w.see("Not added")
    w.step("phone wallets", 600)
    w.tap("Apple Wallet", wait=1500)
    w.see("The State DMV issued it today")
    w.step("a copy in Apple Wallet", 500)
    w.tap("Done")
    w.see("They will see")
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
    w.see("Sample addresses")
    w.step("new address", 600)
    w.tap("Send the letter")
    w.see("Letter sent today")
    w.step("letter sent", 600)
    w.tap("Confirm with the letter")
    w.see("Change your current address")
    w.step("address confirmed", 600)
    w.expect("the new address is the current one", w.visible(page.get_by_text("34 Example Ave, Brooklyn", exact=True)).count(), 0)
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
    w.see("Sample child")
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
    w.see("This sample code doesn’t scan")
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
    w.tap("Veterans Affairs")
    w.tap("Decline")
    w.see("No open requests")
    w.step("tax request approved", 600)
    w.tap("Your phone’s wallet")
    w.see("Also in Apple Wallet")
    w.see("Stays here. It holds your children’s cards.")
    w.step("cards and their copies", 500)
    w.tap("Veteran")
    w.see("because VA issues the copy")
    w.tap("Google Wallet", wait=1500)
    w.see("VA issued it today")
    w.step("a copy in Google Wallet", 500)
    w.tap("Done")
    w.see("Also in Google Wallet")
    w.tap_label("Back")
    w.tap("Activity")
    w.see("AGI, IP PIN, dependents")
    w.see("Shown in person")
    w.see("Issued by the State DMV")
    w.step("activity tab", 500)
    w.tap_label("End sharing with Apple Wallet")
    w.see("Removed from Apple Wallet")
    w.step("copy taken back", 300)
    w.tap("Undo")
    w.see("Issued by the State DMV")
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
    w.tap_label("Close")
    w.see("Verified person")
    w.step("Casey's wallet", 2200)
    w.expect("Casey's cards", w.order(), ["passport", "license", "cac", "refund"])
    refund(w, "Casey Morgan", "$640", "Chase", "Savings", "•••• 0284")
    w.card("cac")
    w.see("At a checkpoint they will see")
    w.step("CAC", 900)
    w.tap("Show at a checkpoint")
    w.see("This sample code doesn’t scan")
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
    w.see("You answered today")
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
    w.expect("the age choice hides the printed address", page.get_by_text("12 Sample St, Columbus").count(), 0)
    w.tap("Compare addresses")
    w.tap("Change your current address")
    w.tap("21 Example Ln, Jersey City")
    w.tap_label("Close")
    w.expect("an unsent letter changes nothing", w.held("Confirm with the letter"), False)
    w.tap("Change your current address")
    w.tap("21 Example Ln, Jersey City")
    w.tap("Send the letter")
    w.see("34 Example Ave, Brooklyn")
    w.see("Letter sent today")
    w.tap_label("Back")
    w.expect("person returns to license", w.at("/license"), True)
    w.tap("Whole card")
    w.tap("12 Sample St, Columbus")
    w.see("21 Example Ln, Jersey City")
    w.tap("Confirm with the letter")
    w.see("21 Example Ln, Jersey City")
    w.expect("the old current address is gone", page.get_by_text("34 Example Ave, Brooklyn").count(), 0)
    w.tap_label("Back")
    w.tap("Whole card")
    w.tap("Show a code")
    w.tap("See what they see")
    w.see("12 Sample St, Columbus")
    w.expect("the printed address stays on the ID", page.get_by_text("21 Example Ln, Jersey City").count(), 0)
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
    w.in_view("03 / 2033")
    w.tap("In a browser", wait=450)
    w.in_view("login.gov")
    w.in_view("03 / 2033")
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
    w.in_view("Sample data only. Nothing is saved or sent.", one_line=True)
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
        w.in_view("12 Sample St, Columbus")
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
    path = w.url + "missing-screen"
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
        page.goto(w.url)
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
    focus("Records")
    selected("Records")
    press("ArrowRight")
    focus("Share")
    selected("Share")
    w.expect("no wallet behind Share", page.get_by_role("button", name="Account and settings").count(), 0)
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
    focus("Share")
    press("End")
    selected("Activity")
    press("Home")
    selected("Wallet")
    w.step("keyboard tabs, switches and Close")

    initial = w.box(CARDS["refund"])["y"]
    press("Tab")
    focus("Addresses differ")
    press("Enter")
    w.see("Mailing addresses")
    press("Tab")
    focus("Back")
    press("Enter")
    focus("Addresses differ")
    press("Tab")
    focus("Account and settings, JR")
    press("Enter")
    w.expect("current sample person", page.get_by_role("radio", name="Jordan Rivera", checked=True).count(), 1)
    press("Tab")
    focus("Close")
    press("Enter")
    focus("Account and settings, JR")
    press("Tab")
    focus("Verified person. Name Jordan Rivera.")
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

    w.start(664)

    def tab_to(label):
        for _ in range(5):
            press("Tab", 80)
            if (page.evaluate("document.activeElement.ariaLabel") or "").startswith(label):
                return
        focus(label)

    tab_to("Wallet")
    press("ArrowRight")
    selected("Records")
    tab_to("Social Security")
    press("Enter")
    tab_to("Pull a copy")
    press("Enter")
    w.see("Pulled into wallet")
    tab_to("Choose where to send")
    press("Enter")
    tab_to("IRS.")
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
    tab_to("Approve ongoing sharing")
    press("Enter")
    w.see("Your receipt is in Activity.")
    tab_to("Done")
    press("Enter")
    focus("Choose where to send")
    w.in_view("No Social Security numbers or proof of custody.")
    page.set_viewport_size({"width": 390, "height": 600})
    page.wait_for_timeout(300)
    press("Shift+Tab")
    w.expect("scrolling document can take focus", page.evaluate("document.activeElement.tabIndex === 0 && document.activeElement.scrollHeight > document.activeElement.clientHeight"), True)
    press("PageDown", 350)
    w.expect("keyboard scrolls the document", page.evaluate("document.activeElement.scrollTop > 0"), True)
    press("Tab")
    focus("Choose where to send")
    w.step("review, approve and read a record by keyboard")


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
        ("U.S. Postal Service", "34 Example Ave, Brooklyn", "78 Example Ct, Fayetteville"),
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


def choose_casey(w: Wallet):
    w.tap_label("Account and settings")
    w.tap("Casey Morgan")
    w.tap_label("Close", wait=1800)


def record_tab(w: Wallet, name):
    w.page.get_by_role("tab", name=name, exact=True).click()
    w.page.wait_for_timeout(100)


def pulls(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person, total in (("Jordan", 28), ("Casey", 13)):
            if person == "Casey":
                record_tab(w, "Wallet")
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
                    w.step(f"{person} pulls {agency}")
                    w.tap_label("Back", wait=35)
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
            w.expect("no new sharing", page.get_by_role("button", name="End sharing with").count(), 1)
            record_tab(w, "Wallet")
            w.tap_label("Account and settings")
            w.tap("Start this wallet over")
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


def deliver(w: Wallet, button, recipients=1, result="Record sent"):
    page = w.page
    w.tap(button, wait=50)
    w.see("Waiting for answers")
    page.clock.fast_forward(550)
    w.see("Confirmed")
    w.expect("the source answers first", page.get_by_text("Received", exact=True).count(), 0)
    page.clock.fast_forward(1600)
    w.see(result)
    if result == "Record sent":
        w.expect("receivers answered", page.get_by_text("Received", exact=True).count(), recipients)
    w.see("Done")
    w.expect("no personal values in the route", any(s in page.url for s in ("Jordan", "Casey", "Rivera", "Morgan", "1988", "1996", "74%2C820")), False)


def receipt_fields(w: Wallet):
    receipt = w.page.get_by_role("region", name="Record sent", exact=True)
    lines = [s.strip() for s in receipt.inner_text().splitlines()]
    return lines[lines.index("ONE TIME") + 1:lines.index("Your receipt is in Activity.")]


def check_one_time_receipt(w: Wallet, source, jordan):
    person = "Jordan Rivera" if jordan else "Casey Morgan"
    service = ["Branch", "Navy", "Service began", "Sep 1, 2008", "Service ended", "Aug 31, 2014"] if jordan else ["Status", "Active duty", "Service began", "Jul 10, 2017"]
    expected = {
        "SSA": ["Name", person],
        "USPS": ["Mailing address", "34 Example Ave, Brooklyn" if jordan else "78 Example Ct, Fayetteville"],
        "IRS": ["Tax year", "2025", "Adjusted gross income", "$72,410" if jordan else "$45,050"],
        "Defense": ["Name", person] + service,
        "Medicare": ["Part A · hospital", "Jul 1, 2022", "Part B · medical", "Jul 1, 2022", "Coverage", "Active"],
        "VA": ["Combined rating", "40%", "Effective date", "Aug 1, 2025"],
    }
    w.expect(f"exact fields sent by {source}", receipt_fields(w), expected[source])


def push_cases(w: Wallet):
    page = w.page
    page.clock.install()
    page.emulate_media(reduced_motion="reduce")
    try:
        w.start(664)
        for person in ("Jordan", "Casey"):
            jordan = person == "Jordan"
            if not jordan:
                record_tab(w, "Wallet")
                choose_casey(w)
            record_tab(w, "Records")
            w.tap("Social Security")
            w.tap("Pull a copy", wait=60)
            page.clock.fast_forward(1500)
            w.tap("Choose where to send")
            w.tap("IRS")
            w.expect("once by default", page.get_by_role("radio", name="Once", checked=True).count(), 1)
            w.see("$74,820" if jordan else "$46,250")
            w.expect("no other years", page.get_by_text("2024 earnings").count(), 0)
            w.expect("family must be chosen", page.get_by_role("switch", name="Share Family link", checked=False).count(), int(jordan))
            w.tap_label("Share Name", exact=True)
            page.get_by_role("button", name="Approve once", disabled=True).click(force=True)
            w.see("Name is needed")
            w.tap_label("Share Name", exact=True)
            if jordan:
                w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            w.in_view("Updates go automatically")
            deliver(w, "Approve ongoing sharing")
            w.see("Sam Rivera and Mia Rivera" if jordan else "Casey Morgan")
            w.tap("Done")
            w.see("Shared with IRS")
            w.tap("Choose where to send")
            w.tap("IRS")
            w.expect("no duplicate ongoing grant", page.get_by_role("radio", name="Ongoing").count(), 0)
            w.see("Updates are already on")
            w.tap_label("Close")
            w.tap_label("Back")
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
            w.step(f"{person} ends SSA updates")
            record_tab(w, "Records")
            w.tap("Social Security")
            w.tap("Choose where to send")
            w.tap("IRS")
            w.tap_label("Share 2025 earnings")
            deliver(w, "Approve once")
            check_one_time_receipt(w, "SSA", jordan)
            w.expect("no family link without consent", page.get_by_text("Parent of", exact=True).count(), 0)
            w.tap("Done")
            w.tap_label("Back")

            routes = [
                ("Social Security", "Education", "Name", "SSA"),
                ("Social Security", "IRS and Education", "Name", "SSA"),
                ("Internal Revenue Service", "Education", "$72,410" if jordan else "$45,050", "IRS"),
                ("Department of Defense", "VA" if jordan else "Education", "Navy" if jordan else "Active duty", "Defense"),
                ("U.S. Postal Service", "IRS", "34 Example Ave, Brooklyn" if jordan else "78 Example Ct, Fayetteville", "USPS"),
            ]
            if jordan:
                routes.extend([
                    ("U.S. Postal Service", "VA", "34 Example Ave, Brooklyn", "USPS"),
                    ("U.S. Postal Service", "IRS and VA", "34 Example Ave, Brooklyn", "USPS"),
                    ("Veterans Affairs", "DMV", "40%", "VA"),
                    ("Medicare · CMS", "VA", "Jul 1, 2022", "Medicare"),
                ])
            for agency, receiver, value, source in routes:
                open_file(w, agency)
                w.tap("Choose where to send", wait=55)
                w.tap(receiver, wait=55)
                w.see(value)
                if source == "IRS":
                    w.see("FAFSA has its own consent process")
                    w.expect("tax data is one time only", w.held("Ongoing"), False)
                    w.expect("no wages sent with income", page.locator('[role="region"]:not([inert])').get_by_text("W-2 wages").count(), 0)
                deliver(w, "Approve once", len(receiver.split(" and ")))
                w.see(value)
                check_one_time_receipt(w, source, jordan)
                w.step(f"{person} sends {source} to {receiver}")
                w.tap("Done", wait=60)
                w.see("Shared with")
                leave_file(w)
            record_tab(w, "Activity")
            total = sum(len(r[1].split(" and ")) for r in routes) + 2
            w.expect("one receipt per receiver including ended", page.get_by_role("button", name="See details ·").count(), total)
            w.expect("no ongoing grants for one-time records", page.get_by_role("button", name="End sharing").count(), 1)
            w.step(f"{person} all delivery receipts")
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
                record_tab(w, "Wallet")
                choose_casey(w)
            record_tab(w, "Records")
            open_file(w, "Census Bureau")
            w.tap("IRS address check · Blocked")
            w.see("Not allowed")
            w.see("Title 13, section 9")
            w.expect("no way to grant access", w.held("Approve"), False)
            w.tap("Use a mailing address instead")
            w.see("Mail forwarding")
            w.expect("the alternative requires a separate pull", w.held("Pull a copy"), True)
            w.tap_label("Back")
            w.see("Age search transcript")
            leave_file(w)
            open_file(w, "U.S. Postal Service")
            w.tap("Choose where to send")
            w.tap("DMV")
            deliver(w, "Check and send if accepted", result="Not accepted")
            w.see("No address was sent")
            w.see("This DMV needs proof of where you live")
            w.tap("Done")
            w.expect("refusal grants no access", page.get_by_text("Shared with DMV").count(), 0)
            leave_file(w)
            open_file(w, "State DMV")
            wrong = "04/21/1988" if jordan else "09/13/1996"
            right = "04/12/1988" if jordan else "09/03/1996"
            w.see(wrong)
            w.see(f"Passport · {right}")
            w.tap("Ask the DMV to fix it")
            w.see(right)
            w.expect("the wrong date is not sent", page.locator('[role="region"]:not([inert])').get_by_text(wrong, exact=True).count(), 0)
            deliver(w, "Ask for a correction", result="Request received")
            w.see("In review")
            w.tap("Done")
            w.see("Correction in review")
            w.see(wrong)
            w.expect("no duplicate request", w.held("Ask the DMV to fix it"), False)
            leave_file(w)
            record_tab(w, "Activity")
            w.see("Refused")
            w.see("Correction requested")
            w.tap_label("See details · USPS to DMV")
            w.expect("the blocked case has no receipt", page.get_by_text("Census to IRS", exact=True).count(), 0)
            w.expect("no address in refusal", page.get_by_text("Mailing address ·").count(), 0)
            w.expect("no grants", page.get_by_role("button", name="End sharing").count(), 1)
            w.step(f"{person} limits and correction")
            record_tab(w, "Share")
            agency = "Veterans Affairs" if jordan else "Department of Education"
            w.tap(agency)
            w.see("Record request")
            w.tap_label("Share Name", exact=True)
            w.in_view("Name is needed")
            w.expect("cannot grant without the required name", page.get_by_role("button", name="Approve once", disabled=True).count(), 1)
            w.tap_label("Close")
            w.tap(agency)
            w.see("Sep 1, 2008" if jordan else "Jul 10, 2017")
            w.expect("incoming is once", w.held("Ongoing"), False)
            deliver(w, "Approve once")
            check_one_time_receipt(w, "Defense", jordan)
            w.tap("Done")
            w.expect("a request is answered once", w.held(f"{agency}. Asks"), False)
            record_tab(w, "Activity")
            w.see("Defense to VA" if jordan else "Defense to Education")
            w.expect("request adds no saved copy", page.get_by_text("Pulled", exact=True).count(), 3)
            w.step(f"{person} answers a record request")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def pull_again(w: Wallet):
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
            old = "12 Sample St, Columbus" if jordan else "Casey Whitfield"
            current = "34 Example Ave, Brooklyn" if jordan else "Casey Morgan"
            other = "VA" if jordan else "Education"
            w.in_view(label, one_line=True)
            record_tab(w, "Records")
            open_file(w, "Internal Revenue Service")
            w.see(old)
            leave_file(w)
            record_tab(w, "Wallet")
            w.tap(label)
            w.see(current)
            w.see(old)
            w.tap(f"Pull a copy from {source}", wait=50)
            page.clock.fast_forward(1500)
            w.see("Choose who to update")
            w.expect("two old files", page.get_by_role("switch", checked=True).count(), 2)
            w.tap_label(f"Update {other}")
            w.tap_label("Update IRS")
            w.expect("no recipients", page.get_by_role("button", name="Review update", disabled=True).count(), 1)
            w.tap_label("Update IRS")
            w.tap("Review update")
            w.see(f"{source} to IRS")
            w.expect("sends just the mismatch", page.get_by_role("switch").count(), 1)
            w.tap_label("Close")
            w.see(old)
            w.expect("an unapproved change matches no files", page.get_by_text("Matches", exact=True).count(), 0)
            w.tap("Review update")
            deliver(w, "Approve once")
            w.tap("Done")
            w.expect("only IRS matches", page.get_by_text("Matches", exact=True).count(), 1)
            w.see(old)
            w.tap_label("Back")
            w.tap(label)
            w.tap("Review update")
            w.tap_label("Ongoing", exact=True)
            deliver(w, "Approve ongoing sharing")
            w.tap("Done")
            w.see("Updated records")
            w.expect("all files agree", page.get_by_text("Matches", exact=True).count(), 2)
            w.tap("Done")
            w.expect("wallet clears the difference", w.held(label), False)
            record_tab(w, "Activity")
            w.tap_label(f"End sharing {source} to {other}", wait=440)
            w.see("Updates ended today")
            record_tab(w, "Records")
            w.tap("Income and work")
            w.expect("prior copy marked as old", w.held("New version"), True)
            w.tap("Internal Revenue Service")
            w.see(old)
            w.expect("stale evidence cannot be sent", w.held("Choose where to send"), False)
            w.tap_label("About this record")
            w.see("New version")
            w.see("Updated Dec 13, 2026")
            w.tap_label("Close")
            w.see(old)
            pull_again(w)
            copy = page.get_by_role("region", name="Your copy", exact=True)
            w.expect("new version shows the current value", copy.get_by_text(current, exact=True).count(), 1)
            w.expect("new version has replaced the old", copy.get_by_text(old, exact=True).count(), 0)
            leave_file(w)
            w.see("Documents · 2")
            open_file(w, "Veterans Affairs" if jordan else "Department of Education")
            w.see(current)
            leave_file(w)
            record_tab(w, "Wallet")
            w.expect("ending future updates keeps the correction", w.held(label), False)
            w.tap_label("Verified person. Name")
            w.see(old)
            w.tap_label("Back")
            record_tab(w, "Records")
            open_file(w, "State DMV")
            leave_file(w)
            record_tab(w, "Wallet")
            w.in_view("Dates differ", one_line=True)
            w.tap("Dates differ")
            w.tap("Ask the DMV to fix it")
            deliver(w, "Ask for a correction", result="Request received")
            w.tap("Done")
            w.tap_label("Back")
            w.in_view("Date in review", one_line=True)
            w.tap("Date in review")
            w.see("Correction in review")
            w.see("04/21/1988" if jordan else "09/13/1996")
            w.expect("no second correction", w.held("Ask the DMV to fix it"), False)
            w.tap_label("Back")
            w.tap_label("Account and settings")
            w.tap("Start this wallet over")
            w.see(label)
            record_tab(w, "Records")
            w.see("Documents · 0")
            record_tab(w, "Wallet")
            w.step(f"{person} compares and fixes two files")
    finally:
        page.emulate_media(reduced_motion="no-preference")


def confirm_home(w: Wallet, new):
    w.tap_label("Verified person. Name")
    w.tap("Change your current address")
    w.tap(new)
    w.tap("Send the letter")
    w.expect("unconfirmed address cannot be forwarded", w.held("Update mail forwarding"), False)
    w.tap("Confirm with the letter")
    w.tap("Update mail forwarding")
    w.see("Wallet to USPS")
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
            first = "90 Sample Blvd, Queens" if jordan else "15 Sample Way, Tacoma"
            second = "21 Example Ln, Jersey City" if jordan else "40 Example Dr, El Paso"
            record_tab(w, "Records")
            open_file(w, "U.S. Postal Service")
            w.tap("Choose where to send")
            w.tap("IRS and VA" if jordan else "IRS")
            w.tap_label("Ongoing", exact=True)
            deliver(w, "Approve ongoing sharing", 2 if jordan else 1)
            w.tap("Done")
            leave_file(w)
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
                w.see("Updates only to VA")
                w.tap_label("About this record")
                w.see("Updates only to VA")
                w.tap("Back to your copy")
                leave_file(w)
            record_tab(w, "Wallet")
            confirm_home(w, first)
            w.see(f"also send this address to {recipient} automatically")
            w.tap_label("Close")
            w.tap_label("Back")
            record_tab(w, "Activity")
            w.expect("confirming a move alone sends nothing", page.get_by_text("Automatic update ·").count(), 0)
            record_tab(w, "Wallet")
            w.tap_label("Verified person. Name")
            w.tap("Update mail forwarding")
            deliver(w, "Send address to USPS", 2)
            w.see("Automatic update from your wallet")
            w.tap("Done")
            w.expect("order matches", w.held("Update mail forwarding"), False)
            w.tap_label("Back")
            record_tab(w, "Activity")
            w.expect("one automatic receipt", page.get_by_text("Automatic update ·").count(), 1)
            w.tap_label(f"See details · USPS update to {recipient}")
            w.see(f"Mailing address · {first}")
            if jordan:
                w.expect("no update to the IRS", page.get_by_text("USPS update to IRS").count(), 0)
            w.tap_label(f"End sharing USPS to {recipient}", wait=420)
            record_tab(w, "Wallet")
            confirm_home(w, second)
            w.see("Only USPS gets the new address")
            w.tap("Send address to USPS", wait=70)
            w.tap_label("Close", wait=45)
            w.tap_label("Back", wait=45)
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
                w.see("34 Example Ave, Brooklyn")
                leave_file(w)
            record_tab(w, "Wallet")
            w.step(f"{person} updates and stops forwarding")
            w.tap_label("Account and settings")
            w.tap("Start this wallet over")
            record_tab(w, "Records")
            open_file(w, "Social Security")
            w.tap("Choose where to send")
            w.tap("IRS")
            w.tap_label("Ongoing", exact=True)
            w.tap("Approve ongoing sharing", wait=55)
            w.tap_label("Close", wait=45)
            leave_file(w)
            record_tab(w, "Wallet")
            w.tap_label("Account and settings", wait=45)
            w.tap("Start this wallet over", wait=45)
            page.clock.fast_forward(2500)
            record_tab(w, "Activity")
            w.expect("no grant after reset", w.held("End sharing SSA to IRS"), False)
            w.expect("no receipt after reset", w.held("See details ·"), False)
            record_tab(w, "Wallet")
            w.step(f"{person} resets during an approval")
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
            record_tab(w, "Records")
            open_file(w, "Social Security")
            name = "Jordan Rivera" if jordan else "Casey Morgan"
            amounts = {"2024": "$69,560" if jordan else "$42,180", "2023": "$61,300" if jordan else "$38,460"}
            for year, amount in amounts.items():
                w.tap("Choose where to send")
                w.tap("IRS")
                w.expect("starts with the latest year", page.get_by_role("radio", name="2025", checked=True).count(), 1)
                w.tap_label(year, exact=True)
                w.in_view(f"{year} earnings")
                w.in_view(amount)
                w.tap_label(f"Share {year} earnings")
                w.expect("year choice hidden when withholding earnings", w.held("Earnings year"), False)
                w.tap_label(f"Share {year} earnings")
                w.expect("chosen year restored", page.get_by_role("radio", name=year, checked=True).count(), 1)
                w.in_view("SSA already sends wage data to the IRS")
                deliver(w, "Approve once")
                w.expect("one year and no family", receipt_fields(w), ["Name", name, f"{year} earnings", amount])
                w.tap("Done")
            leave_file(w)
            record_tab(w, "Activity")
            w.expect("separate receipts", page.get_by_role("button", name="See details · SSA to IRS").count(), 2)
            w.tap("See details")
            w.see("2024 earnings · " + amounts["2024"])
            w.tap("See details")
            w.see("2023 earnings · " + amounts["2023"])
            w.expect("most recent year withheld", page.get_by_text("2025 earnings").count(), 0)
            w.step(f"{person} shares one earnings year")
            record_tab(w, "Wallet")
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
            w.tap("Choose where to send")
            w.tap("IRS")
            if jordan:
                w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            deliver(w, "Approve ongoing sharing")
            w.tap("Done")
            leave_file(w)
            record_tab(w, "Wallet")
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
            w.expect("older copy is locked", w.held("Choose where to send"), False)
            pull_again(w)
            w.see(family)
            w.tap("Choose where to send")
            w.tap("IRS")
            w.expect("family is still opt-in", page.get_by_role("switch", name="Share Family link", checked=False).count(), 1)
            w.tap_label("Share Family link")
            w.tap_label("Ongoing", exact=True)
            w.in_view("No new children or years")
            deliver(w, "Approve ongoing sharing")
            page.get_by_role("region", name="Record sent").get_by_text(family, exact=True).wait_for()
            w.tap("Done")
            w.tap_label("Back")
            record_tab(w, "Activity")
            w.expect("two approvals", page.get_by_role("button", name="See details · SSA to IRS").count(), 2)
            w.expect("one grant", page.get_by_role("button", name="End sharing SSA to IRS").count(), 1)
            w.tap_label("End all sharing")
            w.see("Nothing is shared right now.")
            w.tap("Undo")
            w.expect("only the new scope is active", page.get_by_role("button", name="End sharing SSA to IRS").count(), 1)
            w.tap_label("End sharing SSA to IRS", wait=420)
            record_tab(w, "Wallet")
            w.step(f"{person} chooses a new family link")
    finally:
        page.emulate_media(reduced_motion="no-preference")


CASES = {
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
    "pulls": pulls,
    "push": push_cases,
    "exceptions": exceptions,
    "mismatch": mismatch_cases,
    "updates": update_cases,
    "scope": family_scope,
    "year": earnings_year,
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
        browser = pw.chromium.launch(args=["--no-sandbox"] if os.geteuid() == 0 else [])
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
