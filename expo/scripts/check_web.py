"""Taps through the web build of the prototype as each sample person and reports anything that went wrong.

It serves ../prototype under /gsa/prototype/ (the address GitHub Pages uses), opens it in a headless browser at
phone size, drags the cards about, walks every flow, and prints the sounds each step started. It exits with an
error if the page logged a console error, a request failed, or something did not end up where it should. It also
starts the mock identity provider in ../idp-mock (which needs node) and signs in, creates an account, resets a
password, manages an account and goes to an invented agency and back.

    npm run export:web
    pip install playwright && playwright install chromium
    python3 scripts/check_web.py [--shots DIR]

Pass --shots to keep a picture of each screen.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
import time

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.normpath(os.path.join(HERE, "..", "..", "prototype"))
PORT = 8766
URL = f"http://127.0.0.1:{PORT}/gsa/prototype/"
API_PORT = 4180
AGENCY_PORT = 4190
AGENCY = f"http://127.0.0.1:{AGENCY_PORT}/"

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

    root = tempfile.mkdtemp(prefix="wallet-")
    os.makedirs(os.path.join(root, "gsa"))
    os.symlink(BUILD, os.path.join(root, "gsa", "prototype"))
    server = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "--bind", "127.0.0.1", "--directory", root], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    node = shutil.which("node") or sys.exit("The sign-in screens are checked against idp-mock, which needs node on the PATH.")
    mock_env = {**os.environ, "IDP_PORT": str(API_PORT), "AGENCY_PORT": str(AGENCY_PORT), "IDP_FRONTEND": URL, "IDP_ORIGINS": ""}
    mock = subprocess.Popen([node, os.path.join(HERE, "..", "..", "idp-mock", "server.mjs")], env=mock_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    errors, failed = [], []
    try:
        with sync_playwright() as pw:
            # Chromium will not start sandboxed as root, which is how most containers run.
            browser = pw.chromium.launch(args=["--no-sandbox"] if os.geteuid() == 0 else [])
            page = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2).new_page()
            page.on("console", lambda m: m.type == "error" and errors.append(m.text[:240]))
            page.on("pageerror", lambda e: errors.append("uncaught: " + str(e)[:240]))
            page.on("response", lambda r: r.status >= 400 and failed.append((r.status, r.url)))
            page.add_init_script(SOUND_SPY)
            count = [0]

            def visible(locator):
                return locator.locator("visible=true").last

            def tap(text, wait=700):
                visible(page.get_by_text(text, exact=True)).click()
                page.wait_for_timeout(wait)

            def tap_label(label, wait=700, card=False, exact=False):
                # A tucked card is mostly hidden behind the cards in front, so tap the strip that shows.
                visible(page.get_by_label(label, exact=exact)).click(position={"x": 90, "y": 18} if card else None)
                page.wait_for_timeout(wait)

            def see(text):
                visible(page.get_by_text(text, exact=False)).wait_for(timeout=8000)

            def step(name, settle=0):
                if settle:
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
                "parks": "National parks pass, National Park Service",
                "itin": "Taxpayer ID, Internal Revenue Service",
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

            page.goto(URL)
            see("Verified person"); step("wallet opens", 2200)

            # The cards can be picked up and moved.
            start = order()
            expect("Jordan's cards", start, ["passport", "license", "family", "veteran", "employee"])
            drag(CARDS["family"], 12, 100); step("Family carried down")
            expect("after carrying Family down", order(), ["passport", "license", "veteran", "family", "employee"])
            drag(CARDS["family"], -8, -60); step("Family carried back")
            expect("after carrying Family back", order(), start)
            drag(CARDS["license"], 6, -50); step("license carried up one place")
            expect("after carrying the license up", order(), ["license", "passport", "family", "veteran", "employee"])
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
            tap("In a browser"); see("The address bar is how they know"); step("the same in a browser", 400)
            tap("Done"); tap("Done")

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
            tap_label("Back"); see("11 cards"); step("wallet counts the new cards", 600)
            expect("the Family card counts three", held("Family, 3 children"), True)

            tap_label(CARDS["veteran"], card=True); see("They will see"); step("veteran", 900)
            tap("Show a code"); see("Any phone camera"); step("veteran code", 500)
            tap("See what they see"); see("Veteran status confirmed"); step("what the checker sees", 900)
            tap("Done"); tap("Done"); tap_label("Back")
            tap_label(CARDS["employee"], card=True); see("Checked with your agency"); step("federal employee", 900)
            tap_label("Back")

            # Adding: a card an agency holds, and people.
            tap("Add a credential or relationship"); see("A card from an agency"); step("add", 600)
            tap("A card from an agency"); see("New for you"); step("agencies asked", 500)
            tap("Add the pass"); see("Checked with the Park Service today"); step("parks pass added", 1600)
            tap_label("Back"); see("12 cards"); step("wallet, with the pass", 2200)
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

            tap_label("Account and settings"); see("Viewing as"); tap("Casey Morgan"); step("account, Casey chosen", 400)
            tap_label("Close"); see("Verified person"); step("Casey's wallet", 2200)
            expect("Casey's cards", order(), ["passport", "license", "cac"])
            tap_label(CARDS["cac"], card=True); see("At a checkpoint they will see"); step("CAC", 900)
            tap("Show at a checkpoint"); see("Any phone camera"); step("CAC code", 500)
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
            expect("Casey now holds a Family card", order(), ["passport", "license", "cac", "family"])
            tap_label("Account and settings"); tap("Start this wallet over"); see("last checked today"); step("started over", 2200)
            expect("Casey's cards after starting over", order(), ["passport", "license", "cac"])

            # Someone with no Social Security number starts signed in, is verified from a passport chip and the
            # IRS's record of their ITIN, and then opens an IRS account.
            tap_label("Account and settings"); see("Viewing as"); tap("Ana Lima"); step("account, Ana chosen", 400)
            tap_label("Close"); see("agencies cannot rely on it yet"); step("Ana's wallet, not verified", 2200)
            expect("Ana holds no cards before verifying", order(), [])
            tap("Share"); see("Once you are verified"); step("Ana's share tab", 500)
            tap("IRS Online Account"); see("You are signed in, not verified"); step("IRS asks, verified person missing", 600)
            tap("Verify without an SSN"); see("What stands in for it"); step("verify without an SSN", 600)
            tap("Agree and start"); see("Check with the IRS"); step("passport chip read", 600)
            tap("Check with the IRS"); see("Finish verifying"); step("IRS record check", 600)
            tap("Finish verifying"); see("In your wallet now"); step("Ana is verified", 1600)
            tap("Answer the IRS"); see("No Social Security number is asked for or sent."); step("IRS request", 600)
            tap("Approve 3 items", wait=3600); see("No open requests"); see("Prove your taxpayer ID"); step("IRS account opened", 600)
            tap("Wallet"); see("Verified person"); step("Ana's wallet, verified", 2200)
            expect("Ana now holds a taxpayer card", order(), ["itin"])
            tap_label(CARDS["itin"], card=True); see("Checked with the IRS today"); step("taxpayer ID", 900)
            tap("Number"); see("As the IRS issued it"); step("taxpayer ID, the number", 500)
            tap("Show a code"); see("new code in"); step("taxpayer ID code", 500)
            tap("Done"); tap_label("Back")
            tap_label("Verified person. Open the details"); see("matches your passport and the IRS"); step("Ana's verified person", 900)
            tap_label("Back")
            tap("Activity"); see("Verified person, ITIN, name, birth date"); see("Passport chip, face, taxpayer ID on record"); step("Ana's activity", 500)
            tap("Wallet")
            tap("Add a credential or relationship"); tap("A card from an agency"); see("Nothing new today"); step("Ana checks for cards", 400)
            tap("Done")

            # The reader on its own. A browser has no NFC, so it reads the sample chip.
            tap_label("Account and settings"); tap("Read a passport chip"); see("No NFC here, so the sample chip stands in."); step("chip reader", 500)
            tap("Read the sample chip"); see("Sample Document Signer"); see("2 of 2 read match the signed list"); see("ANA LIMA"); step("sample chip read", 500)
            tap_label("Close"); tap_label("Close")
            tap_label("Account and settings"); tap("Start this wallet over"); see("agencies cannot rely on it yet"); step("Ana started over", 2200)
            expect("Ana's cards after starting over", order(), [])

            def fill(label, text):
                visible(page.get_by_label(label, exact=True)).fill(text)

            def refused(act):
                marks = len(errors), len(failed)
                act()
                page.wait_for_timeout(500)
                del errors[marks[0]:], failed[marks[1]:]

            def use_code():
                visible(page.get_by_text("Use code", exact=False)).click()
                page.wait_for_timeout(300)

            JORDAN = "Fill in Jordan Rivera · authentication app"
            CASEY = "Fill in Casey Morgan · text message"
            tap_label("Account and settings"); tap("Login.gov account"); see("Invented accounts in the mock"); step("sign-in start", 600)
            tap("Sign in"); see("Forgot your password?"); step("sign in", 500)
            fill("Email address", "jordan.rivera@example.com"); fill("Password", "not the password")
            refused(lambda: tap_label("Sign in", exact=True)); see("The email or password didn’t match."); step("wrong password", 300)
            tap(JORDAN); tap_label("Sign in", exact=True); see("Mock API inbox"); step("authentication app code", 500)
            fill("Code from your authentication app", "000000")
            refused(lambda: tap_label("Continue", exact=True)); see("2 tries left"); step("wrong code", 300)
            use_code(); tap_label("Remember this browser", exact=True); tap_label("Continue", exact=True)
            see("This browser is remembered for 30 days"); step("signed in", 500)
            tap("Manage your account"); see("Sign-in methods"); see("Benefits Desk"); see("1 remembered"); step("account", 600)
            tap_label("Disconnect Benefits Desk"); see("Agencies you sign in to appear here")
            tap_label("Forget all remembered browsers"); see("Skip the second step for 30 days")
            tap_label("Change email address"); fill("New email address", "j.rivera@example.org"); tap("Send a code to the new address")
            see("Changing to j.rivera@example.org"); use_code(); tap("Confirm the new address"); see("Email changed"); step("account, email changed", 400)
            tap_label("Sign out", exact=True); see("Invented accounts in the mock")

            tap("Create an account"); fill("Email address", "sam.okafor@example.com"); tap_label("Send the code", exact=True)
            see("Check your email"); step("confirm email", 500)
            use_code(); tap_label("Continue", exact=True); see("Create a password")
            fill("New password", "short"); refused(lambda: tap_label("Continue", exact=True)); see("Use at least 12 characters.")
            fill("New password", "a long enough passphrase"); see("Long enough"); step("create password", 300)
            tap_label("Continue", exact=True); see("Add a second step"); step("choose a second step", 500)
            tap("Backup codes"); see("Save your backup codes"); step("backup codes", 400)
            tap("Choose another way"); tap("Authentication app"); see("Key to add to your app"); step("add an authentication app", 500)
            use_code(); tap_label("Continue", exact=True); see("Signed in on this device until you sign out."); step("account created", 400)
            tap("Manage your account"); see("Not verified yet"); tap("Get new backup codes"); see("The old codes stopped working."); step("account, new backup codes", 400)
            tap_label("Sign out", exact=True); see("Invented accounts in the mock")

            tap("Reset a password"); tap("Fill in Casey Morgan"); tap_label("Send the code", exact=True); see("Check your email"); use_code()
            tap_label("Continue", exact=True); see("Choose a new password"); fill("New password", "paper lantern over water"); tap_label("Continue", exact=True)
            see("Other devices were signed out."); step("password reset", 400)
            tap_label("Sign in", exact=True); see("Forgot your password?")

            page.goto(AGENCY); see("Reserve a backcountry permit"); step("agency entry", 500)
            refused(lambda: tap("Try to start a sign-in from this page")); see("Refused."); step("agency cannot take a password", 300)
            tap("Continue with Login.gov"); see("Office of Trail Permits is using Login.gov to sign you in."); step("sign in for an agency", 1500)
            fill("Email address", "j.rivera@example.org"); fill("Password", "correct horse battery staple"); tap_label("Sign in", exact=True)
            see("Enter your code"); tap("Use a backup code instead"); see("Each code works once."); step("backup code", 400)
            fill("Backup code", "quiet-harbor-7730"); tap_label("Continue", exact=True)
            see("Nothing is sent until you agree."); see("j.rivera@example.org"); step("consent", 500)
            tap_label("Agree and continue"); see("Next: back to Office of Trail Permits."); step("hand-off", 500)
            tap_label("Continue to Office of Trail Permits"); see("Permit reserved"); see("Signed in, not verified"); step("back at the agency", 600)

            tap("Back to the start"); tap("Reserve a named permit (verified identity)"); see("Office of Trail Permits is using Login.gov to sign you in."); page.wait_for_timeout(1200)
            tap(CASEY); tap_label("Sign in", exact=True); see("Text message to +1 919-555-0117"); step("text message code", 500)
            use_code(); tap_label("Continue", exact=True); see("Office of Trail Permits needs a verified identity."); step("verify identity", 500)
            tap("Read your passport’s chip"); see("A sample is read here."); step("verify, read a chip", 400)
            tap_label("Read the sample chip", wait=2500); see("Is this you?"); see("Ana Lima"); step("verify, review", 400)
            tap_label("Yes, continue"); see("Date of birth"); see("Nothing is sent until you agree."); step("consent with identity", 500)
            tap_label("Don’t share"); see("Nothing was shared"); step("declined", 400)
            tap_label("Continue to Office of Trail Permits"); see("No permit reserved"); step("agency told no", 500)
            tap("Back to the start"); tap("Reserve a named permit (verified identity)"); see("Office of Trail Permits is using Login.gov to sign you in."); page.wait_for_timeout(1200)
            tap(CASEY); tap_label("Sign in", exact=True); see("Text message to +1 919-555-0117"); use_code(); tap_label("Continue", exact=True)
            see("Nothing is sent until you agree."); tap_label("Agree and continue"); tap_label("Continue to Office of Trail Permits")
            see("Permit reserved for Ana Lima"); see("Verified by Login.gov"); step("agency gets a verified person", 600)
            browser.close()
    finally:
        for process in (server, mock):
            process.terminate()
            process.wait(timeout=5)

    print("\nerrors:", errors or "none")
    print("failed requests:", failed or "none")
    if errors or failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
