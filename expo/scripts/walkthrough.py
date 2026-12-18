import argparse
import base64
import io
import json
import re
import shutil
import subprocess
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image, ImageDraw
from playwright.sync_api import expect, sync_playwright

from check_web import serve

ROOT = Path(__file__).resolve().parents[2]
RESULT = ROOT / ".result"
SHOTS = RESULT / "shots"
FILM = RESULT / "walkthrough.mp4"
FPS = 30
GUTTER = 12
WIDTH = 1560 + GUTTER
TOP = 72
BOTTOM = 128
HEIGHT = TOP + 1688 + BOTTOM
INK = "#0A152C"


def space():
    if shutil.disk_usage(ROOT).free < 1_700_000_000:
        raise RuntimeError("Free at least 1.7 GB before recording.")


def bar(page, css, html):
    page.set_content(f"<style>{css}</style>{html}")
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.body.scrollWidth === innerWidth")
    return Image.open(io.BytesIO(page.screenshot())).convert("RGB")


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
        page.set_viewport_size({"width": WIDTH, "height": TOP})
        self.labels = bar(page, self.css + """
            body{display:grid;grid-template-columns:1fr 1fr;column-gap:12px;align-items:center}
            div{display:flex;align-items:center;justify-content:space-between;padding:0 34px}
            span{font-size:23px;letter-spacing:2px;font-weight:700;color:#B9D6FF}
        """, "<div>Casey Morgan<span>VOLUNTEER</span></div><div>Jordan Rivera<span>APPLICANT</span></div>")
        page.set_viewport_size({"width": WIDTH, "height": BOTTOM})

    def caption(self, number, words):
        print(f"{self.frames / FPS:5.1f}  {words}", flush=True)
        label = ["Three yes answers", "One no", "One left out", "Declined"][number - 1]
        self.strip = bar(self.page, self.css + """
            body{padding:0 34px;display:flex;flex-direction:column;justify-content:center;gap:9px}
            b{font-size:23px;letter-spacing:2px;color:#B9D6FF;text-transform:uppercase}
            div{font:500 33px Public}
        """, f"<b>0{number} / 04 &nbsp; · &nbsp; {label}</b><div>{words}</div>")

    def draw(self, images, repeat, touches=()):
        canvas = Image.new("RGB", (WIDTH, HEIGHT), INK)
        canvas.paste(self.labels)
        for i, image in enumerate(images):
            canvas.paste(image, (i * (780 + GUTTER), TOP))
        canvas.paste(self.strip, (0, HEIGHT - BOTTOM))
        for side, x, y, t in touches:
            center = (side * (780 + GUTTER) + round(2 * x), TOP + round(2 * y))
            opacity = min(1, 2 * (1 - t))
            draw = ImageDraw.Draw(canvas, "RGBA")
            draw.circle(center, 26 + 14 * t, fill=(255, 255, 255, int(50 * opacity)),
                        outline=(10, 25, 48, int(132 * opacity)), width=7)
            draw.circle(center, 24 + 14 * t, outline=(255, 255, 255, int(235 * opacity)), width=4)
        data = canvas.tobytes()
        for _ in range(repeat):
            self.stream.write(data)
        self.frames += repeat


@contextmanager
def recording(browser):
    space()
    ffmpeg = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"
    temp = FILM.with_suffix(".partial.mp4")
    command = [
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{WIDTH}x{HEIGHT}", "-r", str(FPS), "-i", "pipe:0",
        "-c:v", "libx264", "-threads", "4", "-preset", "fast", "-crf", "17",
        "-maxrate", "1650k", "-bufsize", "4800k", "-g", "300", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", "-an", str(temp),
    ]
    page = browser.new_page()
    try:
        with subprocess.Popen(command, stdin=subprocess.PIPE) as encoder:
            try:
                film = Film(page, encoder.stdin)
                yield film
            finally:
                encoder.stdin.close()
            if encoder.wait() != 0:
                raise RuntimeError("ffmpeg failed")
        probe = subprocess.check_output([str(Path(ffmpeg).with_name("ffprobe")), "-v", "error",
                                         "-show_streams", "-of", "json", str(temp)])
        video = json.loads(probe)["streams"][0]
        assert video["codec_name"] == "h264" and video["avg_frame_rate"] == "30/1"
        assert (video["width"], video["height"]) == (WIDTH, HEIGHT)
        assert int(video["nb_frames"]) == film.frames and 60 <= float(video["duration"]) <= 120
        assert temp.stat().st_size < 25_000_000
        temp.replace(FILM)
        print(f"{FILM} · H.264 · {FPS} fps · {film.frames / FPS:.1f} seconds · {FILM.stat().st_size:,} bytes")
    finally:
        temp.unlink(missing_ok=True)
        page.close()


class Phones:
    def __init__(self, context, url, height, number, film):
        self.number = number
        self.film = film
        self.height = height
        self.images = [None, None]
        self.pages = [context.new_page(), context.new_page()]
        self.clock = context.clock
        self.clock.install(time=datetime(2026, 12, 13, 16, 0, tzinfo=timezone.utc))
        self.errors = []
        for p, start in zip(self.pages, ["ask", "answer-no" if number == 2 else "answer"]):
            p.on("pageerror", lambda e: self.errors.append(str(e)))
            p.on("console", lambda m: m.type == "error" and self.errors.append(m.text))
            p.on("requestfailed", lambda r: self.errors.append(r.url))
            p.on("response", lambda r: r.status >= 400 and self.errors.append(r.url))
            p.goto(url + "?start=" + start)
        for p in self.pages:
            p.get_by_text("Hold to choose a person").wait_for(state="detached")
            p.get_by_text("Verified person", exact=True).first.wait_for()
            p.evaluate("document.fonts.ready")
        self.clock.pause_at(datetime(2026, 12, 13, 16, 30 + number, tzinfo=timezone.utc))
        self.clock.run_for(2000)
        self.ticks = 0
        context.set_offline(True)

    def caption(self, words):
        if self.film:
            self.film.caption(self.number, words)

    def capture(self, side):
        image = Image.open(io.BytesIO(self.pages[side].screenshot())).convert("RGB")
        assert image.size == (780, self.height * 2)
        self.images[side] = image

    def shot(self, side, name):
        space()
        page = self.pages[side]
        expect(page.get_by_text(re.compile("^(Browser harness · )?Concept, sample data$")).filter(visible=True).last).to_be_visible()
        file = SHOTS / f"{name[:2]}-{'jordan' if side else 'casey'}-{name[3:]}-{self.height}.png"
        page.screenshot(path=file)
        with Image.open(file) as image:
            assert image.size == (780, self.height * 2)
            if "face-id" not in name and "camera-" not in name:
                assert sum(image.convert("L").histogram()[230:]) > 30000, f"Empty screen in {file}"

    def advance(self, frames):
        start = round(1000 * self.ticks / FPS)
        self.ticks += frames
        self.clock.run_for(round(1000 * self.ticks / FPS) - start)

    def hold(self, seconds):
        if not self.film:
            self.clock.run_for(round(1000 * seconds))
            return
        frames = round(seconds * FPS)
        while frames:
            count = min(FPS - self.ticks % FPS, frames)
            for side in (0, 1):
                self.capture(side)
            self.film.draw(self.images, count)
            self.advance(count)
            frames -= count

    def motion(self, frames, sides, fingers=(), age=0):
        if not self.film:
            self.clock.run_for(round(1000 * frames / FPS))
            return
        for frame in range(frames):
            self.advance(1)
            for side in ((0, 1) if frame == 0 or self.ticks % FPS == 0 else sides):
                self.capture(side)
            touches = [(side, x, y, (age + frame) / 12) for side, x, y in fingers if age + frame < 12]
            self.film.draw(self.images, 1, touches)

    def tap(self, side, name, role="button", *, after=21):
        sides = (0, 1) if side == 2 else (side,)
        fingers = []
        for i in sides:
            page = self.pages[i]
            target = page.get_by_role(role, name=name, exact=isinstance(name, str))
            expect(target).to_be_enabled()
            box = target.bounding_box()
            assert box and 0 <= box["y"] and box["y"] + box["height"] <= self.height + 1, (name, box)
            x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
            fingers.append((i, x, y))
            page.mouse.move(x, y)
            page.mouse.down()
        self.motion(5, sides, fingers)
        for i in sides:
            self.pages[i].mouse.up()
        self.motion(after, sides, fingers, 5)

    def play(self):
        ask, answer = self.pages
        number = self.number
        first = number == 1
        tag = ["yes", "no", "skipped", "declined"][number - 1]
        index = [5, 14, 24, 34][number - 1]

        def shot(side, name):
            nonlocal index
            self.shot(side, f"{index:02d}-{tag}-{name}")
            index += 1

        def scan(side):
            self.tap(side, "Scan their reply" if not side else "Scan a request", after=17)
            page = self.pages[side]
            expect(page.get_by_text(re.compile("^Browser harness"))).to_be_visible()
            expect(page.locator("canvas:visible").last).to_be_visible()
            shot(side, "scan-reply" if not side else "scan-request")
            if self.film and first:
                self.film.draw(self.images, 28)
            self.motion(43, (side,))

        if first:
            self.shot(0, "01-home")
            self.shot(1, "02-home")
        self.caption([
            "Casey volunteers at Cinder Mill. Jordan wants a trades training grant.",
            "Same grant, same questions. This time Jordan’s income is right at the limit.",
            "Jordan can answer some questions and skip the rest.",
            "Jordan can also decline the whole request.",
        ][number - 1])
        self.hold(3.7 if first else 2.1)
        self.tap(0, "Verify someone", after=25)
        if first:
            self.shot(0, "03-choose")
            self.caption("Casey is signed in. All three questions start switched off.")
            self.hold(1.8)
        self.tap(0, re.compile("Ask about veteran"), "switch", after=13)
        if first:
            self.hold(0.5)
        self.tap(0, "Under 55", "radio", after=14)
        if first:
            self.hold(0.5)
        self.tap(0, "$60,000", "radio", after=15)
        if first:
            self.shot(0, "04-selected")
            self.caption("The grant is for veterans under 55 with 2025 household income under $60,000.")
        self.hold(2.6 if first else 0.5)
        if first:
            self.caption("The QR code holds Casey’s signed request. It expires in five minutes.")
        self.tap(0, "Ask 3 questions", after=23)
        expect(ask.get_by_role("button", name="Scan their reply")).to_be_visible()
        expect(answer.get_by_role("button", name="Decline")).to_have_count(0)
        shot(0, "request-qr")
        self.hold(2.5 if first else 0.9)
        if first:
            self.caption("Jordan scans in the same app. The browser stands in for the camera.")
        scan(1)
        expect(answer.get_by_role("button", name="Decline")).to_be_visible()
        expect(answer.get_by_role("switch", checked=True)).to_have_count(2 if number == 2 else 3)
        shot(1, "off" if number == 2 else "review")
        if first:
            self.caption("Jordan checks Casey’s verified name and previews each answer and its source.")
            self.hold(5.1)
        elif number == 2:
            self.caption("“No” would reveal income of at least $60,000. It starts switched off.")
            self.hold(4.2)
            self.tap(1, re.compile("Share “No”"), "switch")
            shot(1, "on")
            self.caption("Jordan decides to share “No.”")
            self.hold(1.8)
        elif number == 3:
            self.hold(1.6)
            self.tap(1, re.compile("Share .*household income"), "switch")
            shot(1, "income-off")
            self.caption("Jordan switches off income. Only two answers go into the code.")
            self.hold(2.3)
        else:
            self.hold(2.7)
        if number == 4:
            self.tap(1, "Decline", after=23)
            self.caption("The reply code carries only a refusal. No reason, no answers.")
        else:
            if first:
                self.caption("Jordan approves with Face ID. The app makes the proof on this phone.")
            self.tap(1, re.compile("Show .*Face ID"), after=13)
            shot(1, "face-id")
            self.motion(65, (1,))
            if first:
                self.caption("Casey scans the encrypted reply. Both phones are offline.")
        expect(answer.get_by_text("Nothing else is in this code.")).to_be_visible()
        count = [3, 3, 2, 0][number - 1]
        expect(answer.get_by_text(f"3 questions · {count} answers")).to_be_visible()
        shot(1, "reply-qr")
        self.hold(2.8 if first else 1.5)
        scan(0)
        if number == 4:
            self.caption("Casey sees only “Declined.”")
            expect(ask.get_by_role("region", name="Declined")).to_be_visible()
        else:
            self.caption([
                "Casey’s phone checks all three signatures and the zero-knowledge proof.",
                "“No” is a verified answer. The exact income stays private.",
                "Casey sees “Not shared.” The answer could have been Yes or No.",
            ][number - 1])
            expect(ask.get_by_role("region", name="Their answers").get_by_text(re.compile("^(Yes|No|Not shared)$"))).to_have_text(
                ["Yes", "Yes", ["Yes", "No", "Not shared"][number - 1]])
        self.hold(4.7 if first else 3.8)
        shot(0, "result")
        if not first:
            self.film = None
        else:
            self.caption("Both people can look back at the questions and answers in Activity.")
        self.tap(2, "Done", after=21)
        self.tap(2, "Activity", "tab", after=25)
        for side in (0, 1):
            expect(self.pages[side].get_by_text("Questions and answers", exact=True)).to_be_visible()
            shot(side, "activity")
        if first:
            self.hold(4)
        if number == 4:
            self.after_decline()
        assert not self.errors, self.errors

    def after_decline(self):
        ask, answer = self.pages
        self.tap(2, "Wallet", "tab", after=32)
        self.tap(0, "Verify someone")
        self.tap(0, "Under 35", "radio")
        self.tap(0, "$80,000", "radio")
        self.shot(0, "42-changed-limits")
        self.tap(0, "Ask 2 questions")
        self.tap(1, "Scan a request", after=64)
        expect(answer.get_by_text("These limits are locked. You can decline.")).to_be_visible()
        expect(answer.get_by_role("switch")).to_have_count(0)
        self.clock.run_for(900)
        self.shot(1, "43-locked")
        self.clock.fast_forward(300001)
        self.clock.run_for(900)
        for side, page in enumerate(self.pages):
            expect(page.get_by_role("region", name="Request expired")).to_be_visible()
            self.shot(side, f"{44+side}-expired")
        self.tap(1, "Done")
        self.tap(1, "Scan a request")
        self.shot(1, "46-camera-ready")
        self.tap(1, "Cancel")
        self.tap(0, "Try again")
        self.tap(0, re.compile("Ask about veteran"), "switch")
        self.tap(0, "Under 55", "radio")
        self.tap(0, "$60,000", "radio")
        self.tap(0, "Ask 3 questions")
        self.tap(0, "Scan their reply")
        self.shot(0, "47-camera-ready")
        self.tap(0, "Cancel")
        expect(ask.get_by_role("button", name="Open the other phone")).to_be_visible()
        cover = "c => c.getContext('2d').fillRect(0, 0, c.width, c.height / 2)"
        ask.locator("canvas:visible").last.evaluate(cover)
        self.tap(1, "Scan a request", after=55)
        expect(answer.get_by_text("Couldn’t read that code")).to_be_visible()
        self.shot(1, "48-camera-error")
        self.tap(0, "Scan their reply")
        self.tap(0, "Cancel")
        self.tap(1, "Scan again", after=66)
        self.tap(1, "Show 3 with Face ID", after=79)
        answer.locator("canvas:visible").last.evaluate(cover)
        self.tap(0, "Scan their reply", after=55)
        expect(ask.get_by_text("Couldn’t read that code")).to_be_visible()
        self.shot(0, "49-camera-error")


def run(browser, url, height, film=None):
    for number in range(1, 5):
        space()
        with browser.new_context(viewport={"width": 390, "height": height}, device_scale_factor=2,
                                 has_touch=True, locale="en-US", timezone_id="America/Denver") as context:
            Phones(context, url, height, number, film).play()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots-only", action="store_true")
    args = parser.parse_args()
    space()
    SHOTS.mkdir(exist_ok=True, parents=True)
    with serve() as url, sync_playwright() as pw:
        with pw.chromium.launch() as browser:
            run(browser, url, 664)
            if args.shots_only:
                run(browser, url, 844)
            else:
                with recording(browser) as film:
                    run(browser, url, 844, film)
    print(f"{SHOTS} · {len(list(SHOTS.glob('*.png')))} screens")


if __name__ == "__main__":
    main()
