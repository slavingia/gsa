import argparse
import base64
import io
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright

from check_web import Phone, serve

ROOT = Path(__file__).resolve().parents[2]
RESULT = ROOT / ".result"
SHOTS = RESULT / "shots"
FILM = RESULT / "facts-walkthrough.mp4"
FPS = 30
PACE = 0.72
GUTTER = 12
WIDTH = 1560 + GUTTER
TOP = 72
BOTTOM = 128
HEIGHT = TOP + 1688 + BOTTOM
INK = "#0A152C"


def space():
    if shutil.disk_usage(ROOT).free < 1_300_000_000:
        raise RuntimeError("Free at least 1.3 GB before recording.")


def font(weight):
    file = ROOT / "assets" / "fonts" / f"public-sans-{weight}.woff2"
    data = base64.b64encode(file.read_bytes()).decode()
    return f"@font-face{{font-family:Public; font-weight:{weight}; src:url(data:font/woff2;base64,{data})}}"


class Film:
    def __init__(self, page, stream):
        self.page = page
        self.stream = stream
        self.frames = 0
        self.css = font(500) + font(700) + f"html,body{{height:100%;box-sizing:border-box;margin:0;color:white;background:{INK};font:500 30px Public;white-space:nowrap}}"
        self.labels = self.strip = None

    def bar(self, height, css, html):
        self.page.set_viewport_size({"width": WIDTH, "height": height})
        self.page.set_content(f"<style>{self.css}{css}</style>{html}")
        self.page.evaluate("document.fonts.ready")
        assert self.page.evaluate("document.body.scrollWidth === innerWidth"), html
        return Image.open(io.BytesIO(self.page.screenshot())).convert("RGB")

    def people(self, left, right):
        self.labels = self.bar(TOP, """
            body{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;align-items:center}
            div{display:flex;align-items:center;justify-content:space-between;padding:0 34px}
            span{font-size:23px;letter-spacing:2px;font-weight:700;color:#B9D6FF}
        """, "".join(f"<div>{name}<span>{role}</span></div>" for name, role in (left, right)))

    def caption(self, chapter, words):
        print(f"{self.frames / FPS:5.1f}  {words}", flush=True)
        self.strip = self.bar(BOTTOM, """
            body{padding:0 34px;display:flex;flex-direction:column;justify-content:center;gap:9px}
            b{font-size:23px;letter-spacing:2px;color:#B9D6FF;text-transform:uppercase}
            div{font:500 33px Public}
        """, f"<b>{chapter}</b><div>{words}</div>")

    def draw(self, images, repeat, touch=None):
        canvas = Image.new("RGB", (WIDTH, HEIGHT), INK)
        canvas.paste(self.labels)
        for i, image in enumerate(images):
            canvas.paste(image, (i * (780 + GUTTER), TOP))
        canvas.paste(self.strip, (0, HEIGHT - BOTTOM))
        if touch:
            side, x, y = touch
            center = (side * (780 + GUTTER) + round(2 * x), TOP + round(2 * y))
            draw = ImageDraw.Draw(canvas, "RGBA")
            draw.circle(center, 30, fill=(255, 255, 255, 60), outline=(10, 25, 48, 132), width=7)
            draw.circle(center, 28, outline=(255, 255, 255, 235), width=4)
        data = canvas.tobytes()
        for _ in range(repeat):
            self.stream.write(data)
        self.frames += repeat


class Phones:
    def __init__(self, browser, url, height, film, starts, people):
        self.film = film
        self.height = height
        self.url = url
        self.context = browser.new_context(viewport={"width": 390, "height": height}, device_scale_factor=2)
        self.context.grant_permissions(["clipboard-read", "clipboard-write"])
        self.errors = []
        self.pages = [self.open(start) for start in starts]
        self.images = [None, None]
        if film:
            film.people(*people)

    def open(self, start):
        page = Phone(self.context.new_page())
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.on("console", lambda m: m.type == "error" and self.errors.append(m.text))
        page.on("requestfailed", lambda r: self.errors.append(r.url))
        page.on("response", lambda r: r.status >= 400 and self.errors.append(r.url))
        page.goto(start if start.startswith("http") else self.url + "?start=" + start)
        if not start.startswith("http"):
            page.get_by_text("Hold to choose a person").wait_for(state="detached")
        page.evaluate("document.fonts.ready")
        page.wait_for_timeout(1500)
        return page

    def close(self):
        assert not self.errors, self.errors
        self.context.close()

    def capture(self):
        for side, page in enumerate(self.pages):
            image = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
            assert image.size == (780, self.height * 2)
            self.images[side] = image

    def say(self, chapter, words):
        if self.film:
            self.film.caption(chapter, words)

    def hold(self, seconds):
        if self.film:
            self.capture()
            self.film.draw(self.images, round(seconds * PACE * FPS))

    def roll(self, seconds, touch=None):
        if not self.film:
            self.pages[0].wait_for_timeout(round(seconds * 1000))
            return
        start = time.monotonic()
        written = 0
        while written < round(seconds * FPS):
            self.capture()
            due = min(round(seconds * FPS), max(written + 1, round((time.monotonic() - start) * FPS)))
            self.film.draw(self.images, due - written, touch if written < 9 else None)
            written = due

    def tap(self, side, name, role="button", after=1.0):
        page = self.pages[side]
        target = page.get_by_role(role, name=name, exact=isinstance(name, str)).filter(visible=True).last
        expect(target).to_be_enabled()
        target.scroll_into_view_if_needed()
        box = target.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        if self.film:
            self.capture()
            self.film.draw(self.images, 5, (side, x, y))
        target.click()
        self.roll(after, (side, x, y))

    def wait(self, side, text):
        # An answer can bring another app to the front, so look in whichever one is open now.
        for _ in range(150):
            if self.pages[side].get_by_text(text).filter(visible=True).count():
                return
            self.pages[side].wait_for_timeout(200)
        raise AssertionError(f"never said: {text}")

    def shot(self, side, name):
        space()
        page = self.pages[side]
        page.wait_for_timeout(350)
        file = SHOTS / f"{name}-{self.height}.png"
        page.screenshot(path=file)
        with Image.open(file) as image:
            assert image.size == (780, self.height * 2)
            assert sum(image.convert("L").histogram()[230:]) > 30000 or "scan" in name, f"Empty screen in {file}"


def need(browser, url, height, film):
    chapter = "01 / 03 &nbsp; · &nbsp; A poster says what to bring"
    office = ("Harlow County benefits office", "WEB PAGE, NO APP")
    p = Phones(browser, url, height, film, ["ready", "desk"], [("Rosa Delgado", "APPLICANT"), office])
    p.say(chapter, "The office prints one small code per program. It is a plain link with nothing about anyone.")
    p.tap(1, "Show what you need", after=0.6)
    p.shot(1, "need-poster")
    p.hold(3.4)
    p.pages[0].goto(url + "?start=need-clip&need=1.7.1.d.6_3p150_16")
    p.wait(0, "What to bring · Concept, sample data")
    p.pages[0].get_by_text("Hold to choose a person").wait_for(state="detached")
    p.roll(0.8)
    p.say(chapter, "Rosa’s camera opens it: two facts from the IRS and one from Social Security.")
    p.shot(0, "need-bring")
    p.hold(3.2)
    p.tap(0, "Open America", after=0.8)
    p.say(chapter, "She has none of these apps. An App Clip opens instead: nothing to install.")
    p.shot(0, "need-clip-login")
    p.hold(2.4)
    p.tap(0, "Open", after=1.0)
    p.say(chapter, "Two agencies, so America keeps the checklist and each agency answers for itself.")
    p.shot(0, "need-checklist")
    p.hold(2.6)
    for agency, name, words in (("IRS", "irs", "The IRS clip shows what it will send. One approval, and it returns."),
                                ("SSA", "ssa", "Then Social Security’s. Each fact comes back signed and dated.")):
        p.tap(0, f"Open {agency}", after=0.8)
        p.shot(0, f"need-clip-{name}")
        p.tap(0, "Open", after=0.9)
        p.say(chapter, words)
        p.shot(0, f"need-app-{name}")
        p.hold(2.6)
        if not film and name == "irs":
            p.tap(0, "Cancel")
            p.tap(0, "Open IRS")
            p.tap(0, "Open")
            p.tap(0, "Browser harness: return a forged answer")
            p.shot(0, "need-forged")
            p.tap(0, "Open IRS")
            p.tap(0, "Open")
        p.tap(0, re.compile("^Send with"), after=0.5)
        p.wait(0, "1 of 2 agencies answered" if name == "irs" else "2 of 2 agencies answered")
        p.roll(0.9)
        p.shot(0, f"need-after-{name}")
    p.say(chapter, "Ready. America checked both signatures and makes one code.")
    p.hold(2.4)
    p.tap(0, "Get your code", after=0.9)
    p.shot(0, "need-program")
    p.tap(0, re.compile("^Show code with"), after=0.5)
    p.wait(0, "Show this code")
    p.roll(0.8)
    p.shot(0, "need-code")
    p.tap(1, "Back to checking", after=0.5)
    p.tap(1, "Scan their code", after=0.6)
    p.wait(1, "CHECKED")
    p.roll(0.6)
    p.say(chapter, "The desk’s page checks it: three answers, two agencies, no amounts.")
    p.shot(1, "need-checked")
    p.hold(3.6)
    p.close()
    if film:
        return
    for person, link, name in (("need", "1.2.1.d.6_3p130", "need-one-agency"), ("need", "1.6.1.d.8_10a10", "need-no-app"),
                               ("need", "2.7.1.d.6", "need-newer"), ("need", "1.99.1.d.14", "need-unknown")):
        p = Phones(browser, url, height, None, [f"{person}&need={link}"], [])
        p.shot(0, name)
        if name == "need-one-agency":
            p.tap(0, "Open the IRS app")
            p.shot(0, "need-direct")
            p.tap(0, re.compile("^Show code with"))
            p.wait(0, "Show this code")
            p.shot(0, "need-direct-code")
        if name == "need-no-app":
            p.tap(0, "Open VA")
            p.shot(0, "need-clip-va")
        p.close()
    p = Phones(browser, url, height, None, ["need"], [])
    p.tap(0, "Open the America app")
    p.shot(0, "need-checklist-apps")
    p.tap(0, re.compile("^Open the IRS app"))
    p.shot(0, "need-full-app-irs")
    p.close()
    p = Phones(browser, url, height, None, ["need-jordan"], [])
    p.tap(0, "Open the America app")
    p.tap(0, re.compile("^Open the IRS app"))
    p.tap(0, re.compile("^Send with"))
    p.wait(0, "The office decides.")
    p.shot(0, "need-unmet")
    p.close()
    p = Phones(browser, url, height, None, ["need-casey&need=1.6.1.d.8_10a10"], [])
    p.tap(0, "Use America instead")
    p.tap(0, re.compile("^Open the VA app"))
    p.shot(0, "need-app-va")
    p.tap(0, "Tell America")
    p.wait(0, "The office decides.")
    p.shot(0, "need-no-record")
    p.close()


def ready(browser, url, height, film):
    chapter = "02 / 03 &nbsp; · &nbsp; Get ready for an appointment"
    p = Phones(browser, url, height, film, ["ready", "desk"], [("Rosa Delgado", "APPLICANT"), ("Harlow County benefits office", "WEB PAGE, NO APP")])
    face = re.compile("^Show code with")

    def add(title, name, words, found="Saved"):
        p.tap(0, re.compile("^" + title), after=0.9)
        p.shot(0, f"proofs-add-{name}")
        p.say(chapter, words)
        p.hold(1.4)
        p.tap(0, re.compile("^Add with"), after=0.6)
        p.wait(0, found)
        p.roll(0.8)
        p.shot(0, f"proofs-asked-{name}")
        p.hold(1.2)
        p.tap(0, "Done", after=0.9)

    p.say(chapter, "Rosa has a benefits appointment. She collects proof first, at home.")
    p.shot(0, "proofs-empty")
    p.shot(1, "desk-start")
    p.hold(3.2)
    add("Proof of income", "irs", "Proof of income comes from the IRS. One approval with Face ID. Nothing is typed.")
    add("Social Security benefits", "ssa", "Then Social Security: she receives SSI.")
    if not film:
        add("Military service", "dod", "The Defense Department has no record for her. That is not a No.", "Nothing to save")
    p.say(chapter, "Facts from two agencies. The app shows the programs they appear to meet.")
    p.shot(0, "proofs-collected")
    p.hold(3.6)
    if not film:
        p.tap(0, re.compile("^Proof of income"))
        p.shot(0, "proofs-held-irs")
        p.tap(0, "Back")
        p.tap(0, re.compile("^Military service"))
        p.shot(0, "proofs-none-dod")
        p.tap(0, "Back")
        p.tap(0, re.compile("^Veteran property tax exemption"))
        p.shot(0, "program-missing")
        p.tap(0, "Back")
    p.tap(0, re.compile("^SNAP"), after=1.0)
    p.say(chapter, "SNAP: her income is under the line for a household of two. Both facts are the IRS’s.")
    p.shot(0, "program-snap")
    p.hold(3.8)
    p.tap(0, face, after=0.5)
    p.wait(0, "Show this code")
    p.roll(0.9)
    p.say(chapter, "One code, made now. It carries two answers and no income figure.")
    p.shot(0, "program-code")
    p.hold(2.6)
    p.tap(1, "Scan their code", after=0.6)
    p.shot(1, "desk-scan")
    p.wait(1, "CHECKED")
    p.roll(0.6)
    p.say(chapter, "The caseworker’s web page checks it: the answers, the agency behind each, nothing else.")
    p.shot(1, "desk-checked")
    p.hold(4.6)
    if not film:
        p.tap(1, "Check another")
        p.tap(1, "Scan their code")
        p.wait(1, "Already checked here")
        p.shot(1, "desk-replayed")
    p.tap(1, "Check another", after=0.5)
    p.tap(1, "Show this desk’s code first", after=0.7)
    p.shot(1, "desk-code")
    p.tap(0, "Done", after=0.8)
    p.tap(0, re.compile("^Lifeline"), after=0.9)
    p.say(chapter, "For Lifeline, SSI is enough. This desk asks first, so the code works only here.")
    p.shot(0, "program-lifeline")
    p.hold(2.2)
    p.tap(0, re.compile("^Scan the desk’s code instead"), after=0.5)
    p.wait(0, "Bound to Harlow County benefits office.")
    p.roll(0.6)
    p.shot(0, "program-bound")
    p.hold(1.2)
    p.tap(0, face, after=0.5)
    p.wait(0, "Show this code")
    p.roll(0.8)
    p.shot(0, "program-code-bound")
    p.tap(1, "Scan their code", after=0.6)
    p.wait(1, "CHECKED · FRESH")
    p.roll(0.6)
    p.shot(1, "desk-fresh")
    p.hold(3.2)
    p.tap(0, "Done", after=0.8)
    p.tap(0, re.compile("^SNAP"), after=0.8)
    p.say(chapter, "Or she sends the same proof as a link. It rides after the # and no server holds it.")
    p.tap(0, "Send as a link", after=0.5)
    p.wait(0, "Link ready")
    p.roll(0.8)
    p.shot(0, "program-link")
    p.hold(2.4)
    p.tap(0, "Share the link", after=0.8)
    link = p.pages[0].evaluate("navigator.clipboard.readText()")
    p.pages[1].goto(link)
    p.wait(1, "CHECKED")
    p.pages[1].get_by_text("Hold to choose a person").wait_for(state="detached")
    p.roll(0.6)
    p.shot(1, "desk-link")
    p.hold(3.4)
    if not film:
        p.tap(0, "Close")
        p.tap(0, "Back")
        p.tap(0, "Benefits", "tab")
        p.shot(0, "benefits")
        p.tap(0, "Activity", "tab")
        p.shot(0, "activity-proofs")
    p.close()


def asked(browser, url, height, film, tag, starts, people, opening, questions, review, closing, decline=False):
    chapter = "03 / 03 &nbsp; · &nbsp; Verify someone"
    p = Phones(browser, url, height, film, starts, people)
    p.say(chapter, opening)
    p.shot(0, f"ask-{tag}-picker")
    if tag == "senior":
        p.shot(1, "home")
    p.hold(2.8)
    if not film and tag == "senior":
        p.tap(0, re.compile("^Add another question"))
        p.shot(0, "ask-agencies")
        p.tap(0, re.compile("^Social Security Administration"))
        p.shot(0, "ask-agency-ssa")
        p.tap(0, "Done")
        p.tap(0, re.compile("^Add another question"))
        p.tap(0, re.compile("^Coming later"))
        p.shot(0, "ask-coming-later")
        p.tap(0, "Done")
        p.tap(0, "Done")
    p.tap(0, re.compile("^Ask " + questions), after=0.5)
    p.wait(0, "Show your request")
    p.roll(0.7)
    p.shot(0, f"ask-{tag}-request")
    p.tap(1, "Scan a request", after=0.6)
    p.wait(1, "Review answers")
    p.roll(0.6)
    p.say(chapter, review)
    p.shot(1, f"ask-{tag}-review")
    p.hold(3.4)
    if decline:
        p.tap(1, "Decline", after=1.2)
    else:
        p.tap(1, re.compile("^Show .* with"), after=0.5)
        p.wait(1, "Show your proof")
        p.roll(0.7)
    p.shot(1, f"ask-{tag}-reply")
    p.tap(0, "Scan their reply", after=0.6)
    p.wait(0, "No answers were shared." if decline else "Nothing else was shared.")
    p.roll(0.6)
    p.say(chapter, closing)
    p.shot(0, f"ask-{tag}-answers")
    p.hold(3.4)
    if not film and not decline:
        p.tap(0, "Done")
        p.tap(0, "Activity", "tab")
        p.shot(0, f"ask-{tag}-activity")
    p.close()


def play(browser, url, height, film):
    need(browser, url, height, film)
    ready(browser, url, height, film)
    casey = ("Casey Morgan", "ASKING")
    asked(browser, url, height, film, "senior", ["ask-senior", "rosa-verified"], [casey, ("Rosa Delgado", "ANSWERING")],
          "The other direction. Casey taps one common check: a senior discount.", "1 question",
          "Rosa sees who is asking, the answer and the agency behind it.",
          "Casey learns one thing, from Login.gov: 65 or older. Not a birth date.")
    asked(browser, url, height, film, "property", ["ask-property", "answer"], [casey, ("Jordan Rivera", "ANSWERING")],
          "A veteran’s property tax exemption needs two answers from VA.", "2 questions",
          "Jordan’s rating is 30%. The question is only whether it is 10% or more.",
          "Two yes answers and a real zero-knowledge proof. The rating stays on Jordan’s phone.")
    if film:
        return
    asked(browser, url, height, film, "none", ["ask-property", "ana-verified&front=america&flags=verifySomeone"], [casey, ("Ana Lima", "ANSWERING")],
          "Ana has no VA record at all.", "2 questions",
          "“Can’t answer” is its own state. It is not a No, and Casey won’t see which it was.",
          "Casey sees only that nothing was shared.", decline=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--stills", action="store_true", help="only take the stills at both heights")
    parser.add_argument("--film", action="store_true", help="only record the film")
    args = parser.parse_args()
    space()
    SHOTS.mkdir(parents=True, exist_ok=True)
    ffmpeg = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
    with serve() as url, sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            if not args.film:
                for height in (844, 664):
                    play(browser, url, height, None)
            if args.stills:
                return
            temp = FILM.with_suffix(".partial.mp4")
            command = [
                ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
                "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "pipe:0",
                "-c:v", "libx264", "-threads", "4", "-preset", "fast", "-crf", "20",
                "-maxrate", "1100k", "-bufsize", "4000k", "-g", "300", "-pix_fmt", "yuv420p",
                "-movflags", "+faststart", "-an", str(temp),
            ]
            page = browser.new_page()
            try:
                with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
                    try:
                        film = Film(page, encoder.stdin)
                        play(browser, url, 844, film)
                    finally:
                        encoder.stdin.close()
                    if encoder.wait() != 0:
                        raise RuntimeError("ffmpeg failed")
                probe = subprocess.check_output([str(Path(ffmpeg).with_name("ffprobe")), "-v", "error", "-show_streams", "-of", "json", str(temp)])
                video = json.loads(probe)["streams"][0]
                assert video["codec_name"] == "h264" and (video["width"], video["height"]) == (WIDTH, HEIGHT)
                assert int(video["nb_frames"]) == film.frames and 60 <= float(video["duration"]) < 110, video["duration"]
                assert temp.stat().st_size < 15_000_000
                temp.replace(FILM)
                print(f"{FILM} · H.264 · {FPS} fps · {film.frames / FPS:.1f} seconds · {FILM.stat().st_size:,} bytes")
            finally:
                temp.unlink(missing_ok=True)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
