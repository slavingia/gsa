#!/usr/bin/env python3
"""
Run the notification service and drive both sides of it in one browser window: the agency console on the left and
the app on the right. Nothing is acted but the staff sign-in and the face check: every notice is sealed in the
console's page, carried by the service and opened with the key in the app's page.

    python3 scripts/notify_demo.py                 # check only
    python3 scripts/notify_demo.py --film out/     # also write one GIF per part, and frames as it goes

Needs Playwright (see check_web.py), Pillow for --film, and the web build in ../prototype.
"""
import argparse
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
parser = argparse.ArgumentParser()
parser.add_argument("--film", help="a folder for the GIFs")
parser.add_argument("--headed", action="store_true")
args = parser.parse_args()

sock = socket.socket()
sock.bind(("127.0.0.1", 0))
port = sock.getsockname()[1]
sock.close()
base = f"http://127.0.0.1:{port}"
data = tempfile.mkdtemp(prefix="notify-demo-")
node = shutil.which("node") or sys.exit("node is needed to run the service")
server = subprocess.Popen([node, os.path.join(ROOT, "notify", "server.mjs")], env={**os.environ, "PORT": str(port), "NOTIFY_DATA_DIR": data}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(50):
    try:
        urllib.request.urlopen(base + "/health", timeout=1)
        break
    except OSError:
        time.sleep(0.1)

frames = []
parts = {}
failures = []


def main(page):
    console = page.frame_locator("#console")
    phone = page.frame_locator("#phone")

    def hold(ms=600):
        """Wait, and when filming take a frame about every fifth of a second."""
        if not args.film:
            return page.wait_for_timeout(ms)
        until = time.time() + ms / 1000
        while True:
            frames.append(page.screenshot(type="jpeg", quality=80))
            if time.time() >= until:
                break
            page.wait_for_timeout(120)

    def part(name):
        if args.film and frames:
            parts[part.name] = list(frames)
            frames.clear()
        part.name = name
        if name:
            print(f"\n{name}")

    part.name = None

    def expect(what, got, want=True):
        ok = got == want
        print(f"  {'ok ' if ok else 'NOT'} {what}" + ("" if ok else f": got {got!r}, wanted {want!r}"))
        if not ok:
            failures.append(what)

    def staff(name):
        if console.get_by_role("button", name="Sign out").count():
            console.get_by_role("button", name="Sign out").click()
        console.get_by_role("button", name=name).click()
        hold(700)

    def tab(name):
        console.get_by_role("tab", name=name, exact=True).click()
        hold(500)

    def person(start, lands):
        page.locator("#phone").evaluate("(f, src) => { f.src = src }", f"/app/?start={start}&notify={base}")
        phone.get_by_text(lands).locator("visible=true").first.wait_for()
        phone.get_by_text("Hold to choose a person").wait_for(state="detached")
        hold(900)

    def send(to, template, title, text, url=None, label=None, done="Sealed in this browser and sent."):
        tab("Test")
        console.get_by_label("To", exact=True).select_option(label=to)
        console.get_by_label("Template", exact=True).select_option(value=template)
        console.get_by_label("Heading (sealed)").fill(title)
        console.get_by_label("Message (sealed)").fill(text)
        if url:
            console.get_by_label("Link (optional, sealed)").fill(url)
            console.get_by_label("Words on the link’s button (sealed)").fill(label or "Open")
        hold(700)
        console.get_by_role("button", name="Seal and send").click()
        console.get_by_text(done).wait_for()
        hold(300)

    def arrives(line, heading, also=()):
        banner = phone.get_by_label("Login.gov now " + line).locator("visible=true").first
        banner.wait_for(timeout=15000)
        hold(1500)
        banner.click()
        phone.get_by_text(heading).locator("visible=true").first.wait_for(timeout=15000)
        for words in also:
            phone.get_by_text(words).locator("visible=true").first.wait_for()
        hold(2200)

    def back():
        phone.get_by_label("Back").locator("visible=true").first.click()
        hold(600)

    def state_of(template):
        tab("Overview")
        row = console.locator("tbody tr").filter(has_text=template).first
        return row.locator(".tag").inner_text()

    page.goto(base + "/console/demo.html?start=notices")

    part("irs")  # The IRS, which is already live, tells Jordan about a refund.
    person("notices", "Agencies reach you here through Login.gov.")
    staff("Morgan Ellis")
    send("Jordan Rivera", "refund-update", "Your refund is ready to claim", "We have a $1,284 refund for you. Tell us which account it should go to and we’ll send it.", "https://www.irs.gov/refunds", "Choose an account")
    arrives("IRS: An update about your refund", "Your refund is ready to claim", ["Signed by IRS and checked on this phone.", "IRS is not told whether you opened this."])
    expect("the IRS sees delivered, not opened: this template has no receipt", state_of("refund-update"), "delivered")
    stored = open(os.path.join(data, "audit.jsonl")).read() + (open(os.path.join(data, "state.json")).read() if os.path.exists(os.path.join(data, "state.json")) else "")
    expect("the service kept no word of the message", "1,284" in stored or "ready to claim" in stored, False)
    hold(1200)

    part("any-integration")  # USAJOBS has only ever signed people in. It turns notifications on.
    back()
    staff("Priya Nair")
    console.get_by_role("button", name="Turn on notifications").click()
    console.get_by_text("Notifications are on, in trial mode.").wait_for()
    hold(1500)
    tab("Keys")
    with page.expect_download():
        console.get_by_role("button", name="Make a key in this browser").click()
    console.get_by_text("Made in this browser.").wait_for()
    hold(1500)
    tab("Templates")
    console.get_by_label("Name", exact=True).fill("application-update")
    console.get_by_label("Lock-screen line, English").fill("Your application for job 4471 moved!")
    console.get_by_label("Lock-screen line, Spanish").fill("Una novedad sobre su solicitud")
    console.get_by_role("button", name="Send for review").click()
    console.get_by_text("No numbers").wait_for()
    console.get_by_text("No exclamation marks").scroll_into_view_if_needed()
    hold(2200)
    console.get_by_label("Name", exact=True).fill("application-update")
    console.get_by_label("Lock-screen line, English").fill("An update on your application")
    console.get_by_label("Lock-screen line, Spanish").fill("Una novedad sobre su solicitud")
    hold(600)
    console.get_by_role("button", name="Send for review").click()
    console.get_by_text("Sent for review.").wait_for()
    hold(1500)
    tab("Test")
    console.get_by_role("checkbox", name="Jordan Rivera").check()
    console.get_by_role("button", name="Save test recipients").click()
    console.get_by_text("Saved.").wait_for()
    hold(700)
    send("Jordan Rivera", "application-update", "Your application moved to the hiring manager", "Program Analyst, announcement 4471. Nothing is needed from you now. We’ll email you too.", "https://www.usajobs.gov/applicant/", "See your application")
    arrives("USAJOBS: An update on your application", "Your application moved to the hiring manager", ["Signed by USAJOBS and checked on this phone."])
    tab("Go live")
    console.get_by_label("How is a person told").fill("Every status change also goes to the email address on the application.")
    hold(600)
    console.get_by_role("button", name="Ask to go live").click()
    console.get_by_text("Have one template approved first").wait_for()
    hold(1500)
    staff("Sam Okafor")
    console.get_by_role("button", name="Approve").first.click()
    console.get_by_text("Approved.").wait_for()
    hold(1200)
    staff("Priya Nair")
    tab("Go live")
    console.get_by_label("How is a person told").fill("Every status change also goes to the email address on the application.")
    console.get_by_role("button", name="Ask to go live").click()
    console.get_by_text("Sent to Login.gov for review.").wait_for()
    hold(1000)
    staff("Sam Okafor")
    console.get_by_role("button", name="Approve").first.click()
    console.get_by_text("Approved.").wait_for()
    hold(1200)
    staff("Priya Nair")
    expect("USAJOBS is live", console.locator(".tag.live").first.inner_text(), "live")
    hold(1500)

    part("settings")  # Jordan's switches. Agencies are not told about them.
    back()
    hold(500)
    phone.get_by_text("Notification settings").locator("visible=true").first.click()
    phone.get_by_text("Agencies are not told what you choose here.").locator("visible=true").first.wait_for()
    hold(1500)
    switch = lambda name: phone.get_by_role("switch", name=name, exact=True).locator("visible=true").first
    expect("the new sender has a switch", switch("Notifications from USAJOBS").count(), 1)
    switch("Notifications from IRS").click()
    hold(1000)
    switch("Quiet hours").scroll_into_view_if_needed()
    hold(600)
    switch("Show who it’s from").click()
    phone.get_by_text("Only “You have a new message”").locator("visible=true").first.wait_for()
    hold(1500)
    staff("Morgan Ellis")
    send("Jordan Rivera", "letter-ready", "We updated your mailing address", "A letter confirming your new address is in your online account. A paper copy is in the mail too.")
    page.wait_for_timeout(1500)
    expect("with the IRS switched off, the IRS is told only that it was not delivered", state_of("letter-ready"), "undelivered")
    hold(2000)
    staff("Theo Brandt")
    send("Jordan Rivera", "appointment-soon", "You have an appointment on Thursday", "Primary care, 9:40 a.m. at the Salt Lake City VA Medical Center. If you can’t come, tell us so another veteran can have the time. A letter was mailed too.")
    arrives("You have a new message.", "You have an appointment on Thursday", ["VA is told that you opened this, so it knows whether to mail you."])
    expect("a template with a receipt tells the VA it was opened", state_of("appointment-soon"), "opened")
    hold(1500)

    part("casey")  # Another person, another reason: a name change reaches Social Security.
    person("casey-notices", "Agencies reach you here through Login.gov.")
    staff("Renee Castillo")
    send("Casey Morgan", "record-update", "Your name is updated", "Our records now show the name Casey Morgan. A new card with the same number is in the mail and should reach you in about two weeks.")
    arrives("Social Security: An update to your record", "Your name is updated", ["Signed by Social Security and checked on this phone."])
    hold(1200)

    part("ana")  # A person with a taxpayer ID and a payment plan.
    person("ana-notices", "Agencies reach you here through Login.gov.")
    staff("Morgan Ellis")
    send("Ana Lima", "payment-date", "Your next payment is due June 15", "Your payment plan’s next $85 payment is due on June 15. Nothing changes if it is already scheduled. A reminder is in the mail too.")
    arrives("IRS: A date is coming up", "Your next payment is due June 15", ["IRS is told that you opened this, so it knows whether to mail you."])
    expect("the IRS sees that Ana opened it", state_of("payment-date"), "opened")
    tab("Activity")
    hold(2000)
    part(None)


problems = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not args.headed)
        context = browser.new_context(viewport={"width": 1340, "height": 900}, device_scale_factor=1, accept_downloads=True)
        page = context.new_page()
        # The service refuses a line with a number in it and an early request to go live. Both are part of the story.
        refusal = lambda text: "status of 400" in text or "status of 409" in text
        page.on("console", lambda m: problems.append(m.text) if m.type == "error" and not refusal(m.text) else None)
        page.on("pageerror", lambda e: problems.append(str(e)))
        main(page)
        browser.close()
finally:
    server.terminate()
    shutil.rmtree(data, ignore_errors=True)

if args.film:
    import io

    from PIL import Image

    os.makedirs(args.film, exist_ok=True)
    for name, shots in parts.items():
        images = [Image.open(io.BytesIO(s)).convert("RGB").resize((1005, 675), Image.LANCZOS) for s in shots]
        palette = images[len(images) // 2].quantize(colors=128, method=Image.MEDIANCUT)
        quantized = [i.quantize(palette=palette, dither=Image.NONE) for i in images]
        path = os.path.join(args.film, f"notify-{name}.gif")
        quantized[0].save(path, save_all=True, append_images=quantized[1:], duration=200, loop=0, optimize=True)
        print(f"{path}  {len(shots)} frames  {os.path.getsize(path) // 1024} KB")

print(f"\nconsole errors: {problems or 'none'}")
print(f"failed: {failures or 'none'}")
sys.exit(1 if failures or problems else 0)
