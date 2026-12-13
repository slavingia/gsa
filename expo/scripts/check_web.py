"""Taps through the web build of the prototype as both sample people and reports anything that went wrong.

It serves ../prototype under /gsa/prototype/ (the address GitHub Pages uses), opens it in a headless browser at
phone size, drags the cards about, walks every flow, and prints the sounds each step started. It exits with an
error if the page logged a console error, a request failed, or something did not end up where it should.

    npm run export:web
    pip install playwright && playwright install chromium
    python3 scripts/check_web.py [--shots DIR]

Pass --shots to keep a picture of each screen.
"""
import argparse
import os
import sys
import tempfile
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread

from playwright.sync_api import sync_playwright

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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", help="folder to save a picture of each screen in")
    args = parser.parse_args()
    if not os.path.exists(os.path.join(BUILD, "index.html")):
        sys.exit(f"No web build at {BUILD}. Run `npm run export:web` first.")
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

    errors, failed = [], []
    with serve() as url, sync_playwright() as pw:
        # Chromium will not start sandboxed as root, which is how most containers run.
        browser = pw.chromium.launch(args=["--no-sandbox"] if os.geteuid() == 0 else [])
        page = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
        page.on("console", lambda m: m.type == "error" and errors.append(m.text[:240]))
        page.on("pageerror", lambda e: errors.append("uncaught: " + str(e)[:240]))
        page.on("response", lambda r: r.status >= 400 and failed.append((r.status, r.url)))
        page.on("requestfailed", lambda r: failed.append((r.failure, r.url)))
        page.set_default_timeout(8000)
        page.add_init_script(SOUND_SPY)
        count = [0]

        def visible(locator):
            return locator.locator("visible=true").last

        def tap(text, wait=250):
            visible(page.get_by_text(text, exact=True)).click()
            page.wait_for_timeout(wait)

        def tap_label(label, wait=250, card=False, exact=False):
            # A tucked card is mostly hidden behind the cards in front, so tap the strip that shows.
            visible(page.get_by_label(label, exact=exact)).click(position={"x": 90, "y": 18} if card else None)
            page.wait_for_timeout(wait)

        def see(text):
            visible(page.get_by_text(text, exact=False)).wait_for(timeout=8000)

        def step(name, settle=0):
            if settle and (args.shots or settle >= 700):
                page.wait_for_timeout(settle)
            sounds = page.evaluate("window.__sfx.splice(0)")
            print(f"{name:34s} {', '.join(sounds) or '-'}")
            if args.shots:
                count[0] += 1
                page.screenshot(path=os.path.join(args.shots, f"{count[0]:02d}-{name.replace(' ', '-')}.png"))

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

        def box(label):
            return visible(page.get_by_label(label, exact=False)).bounding_box()

        def held(label):
            return visible(page.get_by_label(label, exact=False)).count() > 0

        def order():
            tops = {name: box(label)["y"] for name, label in CARDS.items() if held(label)}
            return [name for name, _ in sorted(tops.items(), key=lambda item: item[1])]

        def drag(label, dx, dy, steps=14):
            # Press on the strip that shows, move the way a finger would, then let go and wait for it to settle.
            b = box(label)
            x, y = b["x"] + 90, b["y"] + 16
            page.mouse.move(x, y)
            page.mouse.down()
            page.wait_for_timeout(120)
            for i in range(1, steps + 1):
                page.mouse.move(x + dx * i / steps, y + dy * i / steps)
                page.wait_for_timeout(30)
            page.wait_for_timeout(250)
            page.mouse.up()
            page.wait_for_timeout(1000)

        def expect(what, got, want):
            if got != want:
                errors.append(f"{what}: expected {want}, got {got}")

        def at(path):
            return page.url.split("?")[0].rstrip("/").endswith("/prototype" + path)

        def refund(name, amount, bank, kind, mask):
            card = f"Tax refund, IRS · {amount} · "
            expect(f"{name} has a refund waiting", held(card + "Claim"), True)
            tap_label(card, card=True)
            see(f"IRS refund · {amount}"); see("Verified payee"); see(name); see("Verified by Login.gov · IAL2")
            see("No instant deposits")
            choices = page.get_by_role("radio")
            expect("only eligible banks are choices", choices.count(), 2)
            expect("the unavailable bank is not selectable", page.get_by_role("radio", name="Larkspur Row Bank").count(), 0)
            expect("no account picked for you", page.get_by_role("radio", checked=True).count(), 0)
            choices.first.click()
            tap_label("Back")
            expect("leaving before approval keeps the claim", held(card + "Claim"), True)
            tap_label(card, card=True)
            see("Approve deposit")
            choices.last.click()
            tap(bank)
            expect("selected deposit account", page.get_by_role("radio", name=bank, checked=True).count(), 1)
            page.set_viewport_size({"width": 390, "height": 664})
            see("Login.gov verifies your name")
            for detail in ("No instant deposits", "Instant deposits are final"):
                inside = visible(page.get_by_text(detail)).evaluate("""element => {
                    const bounds = element.getBoundingClientRect();
                    for (let p = element.parentElement; p; p = p.parentElement) {
                        if (getComputedStyle(p).overflowY === "auto") {
                            const view = p.getBoundingClientRect();
                            return bounds.top >= view.top && bounds.bottom <= view.bottom;
                        }
                    }
                    return false;
                }""")
                expect(f"{detail} fits before approval", inside, True)
            page.set_viewport_size({"width": 390, "height": 844})
            see("Federal Reserve’s FedNow Service")
            step(f"{name} chooses a bank", 600)
            tap(f"Approve {amount} to {mask}", wait=50)
            see("Sending your refund")
            see("Treasury’s Fiscal Service"); see("Federal Reserve’s FedNow Service")
            for answer, following in [("Approved", "Sent"), ("Sent", "Received")]:
                see(answer)
                expect(f"{answer} before {following}", visible(page.get_by_text(following, exact=True)).count(), 0)
            see("Received"); see("Deposited")
            see(f"{amount} is available now in {kind} {mask}.")
            step(f"{name} gets the refund", 700)
            tap("Done")
            expect("Done returns to the wallet", at(""), True)
            expect("the card confirms the deposit", held(card + "Deposited"), True)
            tap_label(card, card=True)
            see("Deposited"); see(f"{kind} {mask}")
            expect("no second approval on the receipt", page.get_by_role("button", name="Approve").count(), 0)
            tap("Done")
            tap("Activity")
            see(f"{amount} to {bank} · {kind} {mask}")
            expect("one deposit in Activity", page.get_by_text("IRS tax refund", exact=True).count(), 1)
            expect("it cannot be revoked", page.get_by_label("End sharing with IRS tax refund").count(), 0)
            step(f"{name} sees the deposit in Activity", 600)
            tap("Wallet")

        def access_cases():
            page.goto(url)
            see("Verified person")
            page.wait_for_timeout(1900)
            tap_label(CARDS["refund"], card=True)
            tap("Chase")
            tap("Approve $1,284 to •••• 0148", wait=30)
            tap_label("Back", wait=80)
            tap("Activity", wait=80)
            tap_label("End sharing with Medicare.gov", wait=300)
            see("Nothing is shared right now")
            see("$1,284 to Chase · Checking •••• 0148")
            tap("Undo")
            see("$1,284 to Chase · Checking •••• 0148")
            expect("Undo restores only the ended share", held("End sharing with Medicare.gov"), True)
            step("a deposit arrives during Undo")
            tap_label("End sharing with Medicare.gov", wait=20)
            tap("Share")
            tap("Let someone act for you")
            expect("ending a caregiver link removes it", page.get_by_text("Elena Rivera", exact=True).count(), 0)
            tap("Let someone act for you")
            tap("Ask Alex to accept")
            see("Alex accepted")
            tap("Done")
            expect("delegate Done returns to Delegates", at("/delegates"), True)
            tap("Let someone act for you")
            see("Already acts for you at VA")
            expect("no second grant for Alex", held("Ask Alex to accept"), False)
            tap("No end")
            tap("Ask Morgan to accept")
            see("Morgan accepted")
            tap_label("Close")
            see("VA · until you end it")
            expect("both grants are active", page.get_by_label("End access for").count(), 2)
            tap_label("Back")
            tap("Activity")
            tap("End all")
            see("Nothing is shared right now")
            tap("Undo")
            see("Morgan Lee acts for you")
            tap("Wallet")
            see("2 acting for you")
            step("two distinct delegates restored")

            for i in range(2):
                tap_label(CARDS["license"], card=True)
                tap_label("Add to your phone’s wallet")
                tap("Apple Wallet", wait=60)
                see("Adding the copy")
                see("The State DMV issued it today")
                tap("Done")
                tap_label("Back")
                tap("Activity")
                end = "End sharing with Apple Wallet for Driver’s license"
                expect("one active phone copy", page.get_by_label(end).count(), 1)
                tap_label(end, wait=400)
                expect("the active copy is gone", held(end), False)
                expect("each returned copy keeps its own history", page.get_by_text("Issued by the State DMV · ended today", exact=True).count(), i + 1)
                tap("Wallet")
            step("copy reissued and ended again")

        def request_cases():
            page.goto(url)
            see("Verified person")
            tap("Share")
            tap("Tax preparer app")
            tap_label("Close")
            expect("closing defers the request", held("Tax preparer app. Asks"), True)
            tap("Tax preparer app")
            tap("Decline")
            expect("declining clears the request", held("Tax preparer app. Asks"), False)
            tap("Car rental app")
            tap("Decline")
            tap("Trump Accounts")
            tap("Decline")
            see("No open requests")
            tap("Activity")
            expect("declines log no records", page.get_by_text("Nothing shared", exact=True).count(), 3)
            expect("declining grants no access", held("End sharing with Tax preparer app"), False)
            tap("Wallet")
            tap_label(CARDS["license"], card=True)
            see("Nothing shared.")
            tap_label("Back")
            tap_label(CARDS["family"], card=True)
            see("You can still claim this account.")
            tap("Claim")
            tap("Approve and claim")
            see("Done")
            tap_label("Close", wait=1600)
            expect("closing after approval stays in Family", at("/family"), True)
            expect("the approved claim sticks", page.get_by_text("Claim", exact=True).count(), 0)
            tap_label("Back")
            tap("Activity")
            expect("only the successful retry shares records", page.get_by_text("Identity, authority for Mia, SSN", exact=True).count(), 1)
            step("defer, decline and claim later")
            tap("Wallet")
            reset_refund("$1,284")
            tap("Share")
            tap("Tax preparer app")
            tap_label("Share Wage statements, 2026")
            tap("Approve 4 items")
            see("Done")
            tap("Done", wait=1500)
            expect("Done does not pop the next screen", at("/share"), True)
            tap("Activity")
            see("AGI, IP PIN, dependents, wage statements")
            expect("the preparer is active", held("End sharing with Tax preparer app"), True)
            tap("Wallet")
            tap_label("Account and settings")
            tap("Casey Morgan")
            tap_label("Close")
            tap("Share")
            tap("Airline app")
            tap("Decline")
            tap("Airline check-in")
            tap("Decline")
            see("No open requests")
            tap("Activity")
            expect("Casey declined both requests", page.get_by_text("Nothing shared", exact=True).count(), 2)
            expect("Jordan’s return is gone", held("End sharing with Tax preparer app"), False)
            tap("Wallet")
            tap_label(CARDS["cac"], card=True)
            see("Nothing shared.")
            expect("no second airline request", held("Share your traveler number"), False)
            tap_label("Back")
            reset_refund("$640")
            tap("Share")
            expect("both airline requests are back", page.get_by_role("button", name="Airline").count(), 2)
            step("four records and two airline declines")

        def proof_cases():
            page.clock.install()
            page.goto(url)
            see("Verified person")
            page.wait_for_timeout(1800)

            def check(title, button="Show a code"):
                tap(button)
                see("This sample code doesn’t scan")
                tap("See what they see")
                see(f"{title} confirmed")

            def leave(path):
                tap("Done")
                expect(f"Done returns to {path}", at(path), True)

            tap("Share")
            tap("Show your federal ID")
            tap_label("Show my agency")
            tap_label("Show my photo")
            tap_label("Show my name")
            check("Federal employee")
            see("Verified by a federal agency")
            see("Jordan Rivera")
            see("Not sent: agency, photo, job title")
            expect("no photo when turned off", page.get_by_text("Match the photo").count(), 0)
            leave("/employee")
            tap_label("Back")
            expect("federal ID returns to Share", at("/share"), True)
            tap("Prove you served")
            tap_label("Show my photo")
            tap_label("Show my name")
            check("Veteran status")
            see("Jordan Rivera")
            see("Not sent: photo, service record")
            leave("/veteran")
            tap_label("Back")
            tap("Prove you are a citizen")
            check("U.S. citizen")
            see("Not sent: passport number, birth date")
            leave("/passport")
            tap("Identity")
            check("Passport holder")
            see("04/12/1988")
            leave("/passport")
            tap("Whole page")
            check("U.S. passport")
            see("03 / 2033")
            leave("/passport")
            tap_label("Back")
            step("proofs started from Share")
            tap("Wallet")
            tap_label("Account and settings")
            tap("Casey Morgan")
            tap_label("Close")
            page.wait_for_timeout(1900)
            tap_label(CARDS["license"], card=True)
            see("Casey Whitfield")
            tap("Driving")
            check("Licensed to drive")
            see("Casey Whitfield")
            leave("/license")
            tap("Whole card")
            check("Driver’s license")
            see("Casey Whitfield")
            see("56 Sample Rd, Killeen")
            leave("/license")
            tap_label("Add to your phone’s wallet")
            see("Casey Whitfield")
            tap("Done")
            tap_label("Back")
            tap("Share")
            tap("Show your CAC")
            check("Common Access Card", "Show at a checkpoint")
            see("Casey Morgan")
            see("Not sent: DoD ID number")
            leave("/cac")
            tap_label("Show my DoD ID number")
            check("Common Access Card", "Show at a checkpoint")
            see("0000000000")
            see("Not sent: rank, unit")
            leave("/cac")
            tap_label("Back")
            step("old license and current military ID")
            tap("Wallet")
            tap("Add a credential or relationship")
            tap("A card from an agency")
            see("Military Annual Pass")
            tap("Add the pass")
            see("Free each year")
            check("Parks pass")
            see("Not sent: name, how you qualified")
            leave("/parks")
            tap("Whole pass")
            check("National parks pass")
            see("Military Annual Pass")
            see("12 / 2027")
            leave("/parks")
            tap_label("Back")
            tap("Share")
            tap("Show your parks pass")
            tap_label("Back")
            tap("Prove your age")
            check("Over 21")
            page.clock.fast_forward(61000)
            see("Code expired")
            expect("an expired check hides the photo", page.get_by_text("Match the photo").count(), 0)
            expect("an expired check no longer confirms", page.get_by_text("Over 21 confirmed").count(), 0)
            leave("/license")
            tap_label("Back")
            step("annual pass and expired code")

        def family_cases():
            page.goto(url)
            see("Verified person")
            page.wait_for_timeout(1900)
            tap_label(CARDS["family"], card=True)
            tap_label("Sam Rivera, Social Security card")
            see("Sam’s card")
            see("Social Security number")
            see("Hidden")
            tap("Done")
            expect("Sam’s card returns to Family", at("/family"), True)
            tap_label("Sam Rivera, Trump Account")
            see("Sam’s account")
            see("Who can manage it")
            tap_label("Back")
            tap_label("Mia Rivera, Social Security card")
            see("Mia’s card")
            tap("Done")
            tap_label("Mia Rivera, Trump Account")
            tap_label("Close")
            expect("cancel returns to Family", at("/family"), True)
            tap("Add a child")
            tap("Agree and check records")
            tap_label("Close")
            expect("closing the records check adds no child", page.get_by_text("Leo Rivera", exact=True).count(), 0)
            tap_label("Back")
            tap("Share")
            tap("Trump Accounts")
            tap("Approve and claim")
            see("Done")
            tap("Done")
            expect("a request from Share returns there", at("/share"), True)
            tap("Let someone act for you")
            tap("Sam and Mia")
            tap_label("Mia Rivera, Trump Account")
            see("Mia’s account")
            tap("Done")
            tap_label("Back")
            expect("the children row returns to Delegates", at("/delegates"), True)
            tap_label("Back")
            tap("Wallet")
            tap("Add a credential or relationship")
            tap("A child")
            tap("Agree and check records")
            see("Add Leo to Family")
            tap("Add Leo to Family")
            tap_label("Leo Rivera, Social Security card")
            see("Leo’s card")
            tap("Done")
            expect("the new card returns to the confirmation", at("/child-done"), True)
            tap("See your family")
            see("Leo Rivera")
            tap("Done")
            expect("Family opened from Add closes to Wallet", at(""), True)
            tap("Add a credential or relationship")
            tap("A child")
            expect("the existing child opens Family", at("/family"), True)
            expect("no more children offered", held("Add a child"), False)
            tap("Done")
            step("each child’s own cards")

            tap_label("Account and settings")
            tap("Casey Morgan")
            tap_label("Close")
            tap("Add a credential or relationship")
            tap("A child")
            tap("Agree and check records")
            see("Add Avery to Family")
            tap("Add Avery to Family")
            tap("See your family")
            tap_label("Avery Morgan, Social Security card")
            see("Avery’s card")
            see("Casey Morgan")
            tap("Done")
            tap("Done")
            expect("Avery’s Family returns to Wallet", at(""), True)
            reset_refund("$640")
            expect("a fresh Casey wallet has no children", held(CARDS["family"]), False)
            step("Casey opens Avery’s card")

        def reset_refund(amount):
            tap_label("Account and settings"); tap("Start this wallet over")
            see("Verified person"); step("started over", 2000)
            expect("starting over restores the refund", held(f"Tax refund, IRS · {amount} · Claim"), True)
            tap("Activity"); see("Active")
            expect("starting over removes the deposit", page.get_by_text("IRS tax refund", exact=True).count(), 0)
            tap("Wallet")

        page.goto(url)
        see("Verified person"); step("wallet opens", 2200)

        # The cards can be picked up and moved.
        start = order()
        expect("Jordan's cards", start, ["passport", "license", "family", "veteran", "employee", "refund"])
        refund("Jordan Rivera", "$1,284", "Wells Fargo", "Savings", "•••• 0726")
        drag(CARDS["family"], 12, 66); step("Family carried down")
        expect("after carrying Family down", order(), ["passport", "license", "veteran", "family", "employee", "refund"])
        drag(CARDS["family"], -8, -34); step("Family carried back")
        expect("after carrying Family back", order(), start)
        drag(CARDS["license"], 6, -34); step("license carried up one place")
        expect("after carrying the license up", order(), ["license", "passport", "family", "veteran", "employee", "refund"])
        expect("a card moved inside the pocket does not open", at(""), True)
        drag(CARDS["license"], 0, 60); step("and put back")
        expect("after putting the license back", order(), start)
        drag(CARDS["veteran"], 16, -330, steps=20); see("They will see"); step("Veteran carried out of the pocket", 600)
        tap_label("Back"); step("back, and it goes home", 700)
        expect("after carrying Veteran out and coming back", order(), start)
        drag(CARDS["license"], 10, -300, steps=20); see("They will see"); step("license carried out of the pocket", 600)
        expect("a card carried out of the pocket opens", at("/license"), True)
        tap_label("Back"); step("back, and it goes home", 700)
        expect("after carrying the license out and coming back", order(), start)

        # The big card leans under a finger. Leaning it is not a press.
        c = box("Verified person. Open the details")
        page.mouse.move(c["x"] + c["width"] * 0.8, c["y"] + c["height"] * 0.3)
        page.mouse.down()
        for i in range(1, 9):
            page.mouse.move(c["x"] + c["width"] * (0.8 - 0.07 * i), c["y"] + c["height"] * (0.3 + 0.05 * i))
            page.wait_for_timeout(30)
        page.mouse.up()
        page.wait_for_timeout(600)
        expect("leaning the big card does not open it", at(""), True)
        step("big card leaned")

        # The license and the passport: choose how much to show, show a code, and see the checker's side of it.
        tap_label(CARDS["license"], card=True); see("Worked out from your birth date"); step("license", 900)
        tap("Driving"); see("Licensed to drive"); tap("Whole card"); see("License number and class"); tap("Age"); step("license, each amount", 500)
        tap("Show a code"); see("Yes or no, photo only"); tap_label("Sample code"); step("code, renewed by hand", 500)
        tap("See what they see"); see("Over 21 confirmed"); see("Not sent: birth date"); step("what the checker sees", 900)
        tap("In a browser"); see("Look for login.gov"); step("the same in a browser", 400)
        tap("Done"); expect("Done returns to the license", at("/license"), True)

        # The same card in the phone's own wallet: the agency issues the copy, and the button shows it is there.
        tap_label("Add to your phone’s wallet"); see("Not added"); step("phone wallets", 600)
        tap("Apple Wallet", wait=1500); see("The State DMV issued it today"); step("a copy in Apple Wallet", 500)
        tap("Done"); see("They will see")
        expect("the button says the card has a copy", visible(page.get_by_label("In your phone’s wallet. Add to another")).count(), 1)
        tap("Car rental app"); see("Wants to know that you may drive"); step("rental request", 600)
        tap("Approve and share", wait=3600); see("You answered today"); step("rental approved", 600)
        tap_label("Back")
        tap_label(CARDS["passport"], card=True); see("Checked with the State Department today"); step("passport", 900)
        tap("Identity"); tap("Whole page"); see("Passport number and expiry"); tap("Show a code"); see("The whole photo page ·"); step("passport, whole page code", 500)
        tap("Done"); tap_label("Back")

        # The card on top: an address that has gone out of date.
        tap_label("Verified person. Open the details"); see("matches Social Security"); step("verified person", 900)
        tap("Change your current address"); see("Sample addresses"); step("new address", 600)
        tap("Send the letter"); see("Letter sent today"); step("letter sent", 600)
        tap("Confirm with the letter"); see("Change your current address"); step("address confirmed", 600)
        expect("the new address is the current one", visible(page.get_by_text("34 Example Ave, Brooklyn", exact=True)).count(), 0)
        tap_label("Back")

        # Family: claim an account, then add a child.
        tap_label(CARDS["family"], card=True); see("One card for all your children"); step("family", 900)
        tap("Claim"); see("Treasury asks who you are"); step("claim request", 600)
        tap_label("Share Your identity"); tap("Approve and claim"); step("approve while blocked")
        tap_label("Share Your identity"); tap("Approve and claim", wait=3200); see("Add a child"); step("claim approved", 900)
        tap("Add a child"); see("Sample child"); step("about the child", 600)
        tap("Agree and check records"); see("Add Leo to Family"); step("records checked", 400)
        tap("Add Leo to Family"); see("Leo is in your wallet"); step("child added", 1600)
        tap("See your family"); see("Leo Rivera"); step("family, with Leo", 900)
        expect("back on the Family card", at("/family"), True)
        tap_label("Back"); see("12 cards"); step("wallet counts the new cards", 600)
        expect("the Family card counts three", held("Family, 3 children"), True)

        tap_label(CARDS["veteran"], card=True); see("They will see"); step("veteran", 900)
        tap("Show a code"); see("This sample code doesn’t scan"); step("veteran code", 500)
        tap("See what they see"); see("Veteran status confirmed"); step("what the checker sees", 900)
        tap("Done"); expect("Done returns to Veteran", at("/veteran"), True); tap_label("Back")
        tap_label(CARDS["employee"], card=True); see("Checked with your agency"); step("federal employee", 900)
        tap_label("Back")

        # Adding: a card an agency holds, and people.
        tap("Add a credential or relationship"); see("A card from an agency"); step("add", 600)
        tap("A card from an agency"); see("New for you"); step("agencies asked", 500)
        tap("Add the pass"); see("Checked with the Park Service today"); step("parks pass added", 1600)
        tap_label("Back"); see("13 cards"); step("wallet, with the pass", 2200)
        expect("the pass is tucked in last", order(), start + ["parks"])
        tap("Add a credential or relationship"); tap("A card from an agency"); see("Nothing new today"); step("agencies asked again", 400)
        tap("Done")
        tap("Add a credential or relationship"); tap("Someone to act for you"); see("For how long"); tap("Morgan Lee"); tap("Alex Rivera"); tap("90 days"); step("delegate form")
        tap("Ask Alex to accept"); see("What happens next"); step("delegate sent", 1600)
        tap("Done"); see("1 acting for you"); step("wallet, one delegate", 500)
        tap("Add a credential or relationship"); tap("Someone you act for"); see("Who acts for you"); see("Sam, Mia and Leo"); step("delegates", 500)
        tap("End"); see("Access ended for Alex"); step("access ended", 300)
        tap("Undo"); see("Alex Rivera"); step("undone", 500)
        tap_label("Back")

        # A request that can be approved in part, and stays active until it is ended.
        tap("Share"); see("Face to face"); step("share tab", 500)
        tap("Tax preparer app"); see("Wants records to prepare"); step("tax request", 600)
        tap_label("Share Wage statements, 2026"); see("Approve 4 items"); tap_label("Share Wage statements, 2026"); see("Approve 3 items"); step("an optional record, on and off", 300)
        tap("Approve 3 items", wait=3400); see("No open requests"); step("tax request approved", 600)
        tap("Your phone’s wallet"); see("Also in Apple Wallet"); see("Stays here. It holds your children’s cards."); step("cards and their copies", 500)
        tap("Veteran"); see("because VA issues the copy"); tap("Google Wallet", wait=1500); see("VA issued it today"); step("a copy in Google Wallet", 500)
        tap("Done"); see("Also in Google Wallet"); tap_label("Back")
        tap("Activity"); see("AGI, IP PIN, dependents"); see("Shown in person"); see("Issued by the State DMV"); step("activity tab", 500)
        tap_label("End sharing with Apple Wallet"); see("Removed from Apple Wallet"); step("copy taken back", 300)
        tap("Undo"); see("Issued by the State DMV"); step("undone", 600)
        tap_label("End sharing with Tax preparer app"); see("Ended: Tax preparer app"); step("one share ended", 300)
        tap("Undo"); step("undone", 600)
        tap("End all"); see("Nothing is shared right now"); step("all ended", 300)
        tap("Undo"); see("Tax preparer app"); step("undone", 600)
        tap("Wallet")

        reset_refund("$1,284")
        expect("Jordan’s starting order", order(), start)
        tap_label("Account and settings"); see("Viewing as"); tap("Casey Morgan"); step("account, Casey chosen", 400)
        tap_label("Close"); see("Verified person"); step("Casey's wallet", 2200)
        expect("Casey's cards", order(), ["passport", "license", "cac", "refund"])
        refund("Casey Morgan", "$640", "Chase", "Savings", "•••• 0284")
        tap_label(CARDS["cac"], card=True); see("At a checkpoint they will see"); step("CAC", 900)
        tap("Show at a checkpoint"); see("This sample code doesn’t scan"); step("CAC code", 500)
        tap("Done")
        tap("Share your traveler number"); see("Known Traveler Number"); step("airline request", 600)
        tap("Approve and share", wait=3200); see("Traveler number shared"); step("airline approved", 600)
        tap_label("Back")
        tap_label(CARDS["passport"], card=True); see("They will see"); step("Casey's passport", 900)
        tap("Airline check-in"); see("Wants your passport details"); step("check-in request", 600)
        tap("Approve and share", wait=4000); see("You answered today"); step("check-in approved", 600)
        tap_label("Back")
        tap("Add a credential or relationship"); tap("A child"); tap("Agree and check records"); see("Add Avery to Family"); tap("Add Avery to Family"); see("Avery is in your wallet"); step("Casey adds a child", 1600)
        tap("Done"); see("1 held for your child"); step("Casey's wallet, with a Family card", 2200)
        expect("Casey now holds a Family card", order(), ["passport", "license", "cac", "refund", "family"])
        reset_refund("$640")
        expect("Casey's cards after starting over", order(), ["passport", "license", "cac", "refund"])
        access_cases()
        request_cases()
        family_cases()
        proof_cases()
        browser.close()

    print("\nerrors:", errors or "none")
    print("failed requests:", failed or "none")
    if errors or failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
