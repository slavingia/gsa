"""Films the announcements for the places a page cannot go. There are three films, and each is a page:

    gov    announce/        “America.gov” drops its “.gov”        america-drop-the-gov-wide.mp4 and -tall.mp4
    ask    announce/ask/    “Ask America anything”                america-ask-anything-wide.mp4 and -tall.mp4
    with   announce/with/   “Login with America”, and the rest    america-with-america-wide.mp4 and -tall.mp4

Wide is 1920 by 1080 and tall is 1080 by 1920, each sixty frames a second, with sound.

    uv run --with playwright --with numpy --with scipy python expo/scripts/make_film.py            every film, both shapes
    ... ask                one film (or gov, or with)
    ... ask tall           one shape of it (or wide)
    ... --silent           no sound
    ... --out ~/Desktop    where to put them; without it, a folder for the purpose in the system's temporary files

The videos are not committed. The page is the film, and this makes a video of it whenever one is wanted.

The page works out every frame from the seconds since it began. This steps it a sixtieth of a second at a time, takes
each frame at twice its size and hands it to ffmpeg, which reduces it and writes the video. Nothing is recorded from a
screen, so a slow machine films exactly what a fast one does. It needs ffmpeg with libx264.

The sound is the app's own (make_sfx.py): its tick, its tap, its cards, and the three rising notes that mean something
was verified, over one quiet chord that opens when the sun comes up. It is laid under the picture by the numbers the
page gives for its moments. A machine that films it cannot hear it, so listen to a new cut before it goes anywhere.

The flag in each page is a copy of the site's drawing and its sky is a copy of the app's. This stops if either has
come apart from its source.
"""
import argparse
import base64
import functools
import http.server
import re
import shutil
import subprocess
import sys
import tempfile
import threading
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
# Each film: where its page is, and what its videos are called.
FILMS = {"gov": ("announce/", "america-drop-the-gov"), "ask": ("announce/ask/", "america-ask-anything"), "with": ("announce/with/", "america-with-america")}
SHAPES = {"wide": (1920, 1080), "tall": (1080, 1920)}
FPS = 60
# The sound: how far the mix is raised, and the height nothing in it may pass, both in decibels against full height.
LEVEL = 8.5
CEILING = -1.5


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def serve():
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_address[1]}"


def same_flag(at):
    drawing = [re.search(r'<symbol id="flag".*?</symbol>', (ROOT / name).read_text(), re.S) for name in ("index.html", f"{at}index.html")]
    if not all(drawing) or drawing[0][0] != drawing[1][0]:
        sys.exit(f"The flag in {at}index.html is no longer the one in index.html. Copy the <symbol id=\"flag\"> across.")


def same_sky(at):
    """Every sky the page has is the app's, from expo/src/sun.ts, colour for colour: its first light, its sunrise, its
    sunset and its dusk. A page has the ones its film passes through, and at least one."""
    hexes = lambda text: re.findall(r"#[0-9A-Fa-f]{6}", text)
    sun = (ROOT / "expo" / "src" / "sun.ts").read_text()
    page = (ROOT / at / "index.html").read_text()
    block = lambda text, name, kind: re.search(rf"const {name}{kind} = \[(.*?)\n\];", text, re.S)
    # The app names its night and its day once and uses the names in each sky. A page writes the colours out.
    named = {name: re.search(rf"const {name}: Hues = (\[.*?\]);", sun)[1] for name in ("NIGHT", "DAY")}
    found = 0
    for name in ("DAWN", "SUNRISE", "SUNSET", "DUSK"):
        theirs, ours = block(sun, name, ": Keys"), block(page, name, "")
        if not theirs:
            sys.exit(f"Could not find the {name} sky in expo/src/sun.ts.")
        if not ours:
            continue
        found += 1
        app = hexes(re.sub(r"\b(NIGHT|DAY)\b", lambda m: named[m[1]], theirs[1]))
        if hexes(ours[1]) != app[: len(hexes(ours[1]))]:
            sys.exit(f"The {name} sky in {at}index.html is no longer the app's, in expo/src/sun.ts. Copy its colours across.")
    if not found:
        sys.exit(f"Could not find a sky in {at}index.html.")


def score(which, cues, path):
    """Writes the sound for one cut of one film as a WAV: `cues` is when each of its moments is, in seconds. It answers
    with how many decibels its loudest moment had to be turned down, which is nothing or next to it unless a recipe
    changed."""
    import numpy as np
    from scipy.ndimage import minimum_filter1d, uniform_filter1d

    sys.path.insert(0, str(Path(__file__).parent))
    import make_sfx as sfx

    sr = sfx.SR
    total = cues["end"]
    n = int(sr * total)
    x = np.arange(n) / sr
    db = lambda v: 10 ** (v / 20)
    ramp = lambda a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))

    def chord(notes, level):
        """Held notes, each two sines a hair apart so it moves a little, each swelling at its own slow pace."""
        out = np.zeros(n)
        for i, (hz, gain) in enumerate(notes):
            breath = 1 - 0.22 * (0.5 + 0.5 * np.sin(2 * np.pi * (0.09 + 0.037 * i) * x + i * 1.7))
            out += gain * breath * (np.sin(2 * np.pi * (hz - 0.21) * x) + np.sin(2 * np.pi * (hz + 0.23) * x + i))
        return out / np.max(np.abs(out)) * db(level)

    def shaped(noise, lean=0.6, sharp=1.5):
        k = np.arange(len(noise)) / len(noise)
        return noise * np.sin(np.pi * k ** lean) ** sharp

    d2, a2, d3, a3, d4, fs4, a4, e5 = 73.42, 110.0, 146.83, 220.0, sfx.D4, 369.99, sfx.A4, sfx.E5
    # The levels below are each thing's height against the others, in decibels. The whole is set at the end.
    if which == "with":
        # This one goes the other way: it opens in the day, and the night's chord is under its end.
        day = chord([(d3, 0.5), (a3, 0.5), (d4, 0.42), (fs4, 0.36), (a4, 0.26), (e5, 0.08)], -19.5) * ramp(0.0, 1.0) * (1 - 0.4 * ramp(1.4, 4)) * (1 - ramp(cues["wipe"] - 0.3, cues["wipe"] + 1.1))
        night = chord([(d2, 0.6), (a2, 0.5), (d3, 0.5), (a3, 0.3), (d4, 0.2), (a4, 0.07)], -21.5) * ramp(cues["wipe"], cues["wipe"] + 1.5) * (1 - ramp(total - 2.4, total - 0.15))
    else:
        night = chord([(d2, 0.6), (a2, 0.5), (d3, 0.5), (a3, 0.3), (d4, 0.2), (a4, 0.07)], -26) * ramp(0.0, 1.1) * (1 - ramp(cues["wipe"], cues["wipe"] + 1.3))
        day = chord([(d3, 0.5), (a3, 0.5), (d4, 0.42), (fs4, 0.36), (a4, 0.26), (e5, 0.08)], -20) * ramp(cues["wipe"] - 0.1, cues["wipe"] + 1.4) * (1 - 0.5 * ramp(cues["wipe"] + 1.6, cues["wipe"] + 4)) * (1 - ramp(total - 2.6, total - 0.15))
    bed = sfx.lowpass(night + day, 2600)

    # The last of it: a low, soft bloom where the light comes up. The octaves over it are for a phone's small speaker.
    bloom = sfx.room(sfx.place([
        (0, sfx.glide(110.0, d2, 0.9, 0.12) * sfx.env(0.9, 0.03, 0.26), 1.0),
        (0, sfx.glide(a3, d3, 0.7, 0.1) * sfx.env(0.7, 0.02, 0.17), 0.6),
        (0, sfx.glide(a4, d4, 0.5, 0.09) * sfx.env(0.5, 0.02, 0.1), 0.16),
        (0, sfx.band(sfx.noise(0.9), 180, 900) * sfx.env(0.9, 0.04, 0.09), 0.2),
    ], 0.9), 0.2, 0.2)
    last = sfx.room(sfx.place([(0, sfx.mallet(d4, 1.6, 0.5, 0.1), 1.0), (0.02, sfx.mallet(a4, 1.6, 0.46, 0.1), 0.6)], 1.8), 0.2, 0.2)
    top = lambda y: y / np.max(np.abs(y))
    part = lambda name: sfx.finish(sfx.RECIPES[name][0](), 0)  # one of the app's sounds at full height, to be set at a level here
    air = lambda dur, f0, f1, width, lean: top(shaped(sfx.sweep(dur, f0, f1, width), lean, 1.4))

    if which == "gov":
        fall = max(0.2, cues["sunk"] - cues["letGo"])
        parts = [
            (cues["swing"], part("tick"), db(-20)),  # the far end lets go
            (cues["swing"] + 0.12, air(0.6, 1700, 380, 0.9, 0.5), db(-27)),  # and swings down
            (cues["letGo"], part("tap"), db(-18)),  # the dot lets go
            (cues["letGo"] + 0.02, air(fall + 0.1, 2400, 220, 0.9, 0.8), db(-21)),  # and it falls
            (cues["sunk"] - 0.06, top(bloom), db(-12)),
            (cues["flag"] - 0.17, part("success"), db(-12)),  # the flag comes whole: the app's own "verified"
            (cues["wipe"] + 0.05, air(1.1, 380, 3200, 0.7, 0.6), db(-25)),  # the sun comes up
            (cues["pill"], part("select"), db(-16)),
            (cues["press"], part("tap"), db(-13)),
            (cues["phones"], part("cardOut"), db(-16)),
            (cues["phones"] + 0.17, part("cardOut"), db(-17)),
            (cues["landed"][0] - 0.1, part("cardIn"), db(-17)),
            (cues["landed"][1] - 0.1, part("cardIn"), db(-18)),
            (cues["url"] + 0.1, top(last), db(-14)),
        ]
    elif which == "with":
        # With America. The button's word turns over on the app's own "chosen", each screen comes up and lands as a
        # card does, softer for the people who come between two turns of the word (`more`). The camera pulls back to all
        # of them on one breath, and a few cards are heard to land. Night comes down on one breath out, the three rising
        # notes are for the line in the night, and “.gov” swings back up and is home on the app's tap. The two soft notes
        # are for the address, as in the others.
        card = lambda at, soft: ((at + 0.02, part("cardOut"), db(-18.5 - soft)), (at + 0.6, part("cardIn"), db(-17.5 - soft)))
        shown = [moment for at in cues["shown"] for moment in card(at, 0)] + [moment for at in cues["more"] for moment in card(at, 3)]
        parts = [
            *[(at, part("select"), db(-17.5 + (i % 2))) for i, at in enumerate(cues["rolls"])],
            *shown,
            (cues["all"] + 0.05, air(1.1, 380, 2200, 0.8, 0.6), db(-25)),  # the camera pulls back
            *[(cues["all"] + 0.5 + 0.11 * i, part("cardIn"), db(-22 - i)) for i in range(5)],  # to a wall of them
            (cues["dusk"], part("cardOut"), db(-19.5)),  # the app goes down
            (cues["wipe"] + 0.05, air(1.15, 2600, 320, 0.7, 0.6), db(-23.5)),  # night comes down
            (cues["work"] + 0.02, part("success"), db(-12)),  # the line in the night
            (cues["gov"], air(0.5, 420, 1900, 0.9, 0.8), db(-25)),  # “.gov” swings back up
            (cues["set"], part("tap"), db(-14.5)),  # and is home
            (cues["jobs"] + 0.1, top(last), db(-13)),
        ]
    else:
        # Ask anything. Every place that comes into the sky is the app's tick, far off, and never two at once: a few
        # that can be counted, then too many to count. They go into the flag on one breath in, the light comes up on
        # the same bloom as the other film's, and each question is typed, sent and answered in the app's own sounds.
        # The three rising notes are kept for the name.
        ticks, before = [], -1.0
        for i, at in enumerate(cues["births"]):
            if at - before < 0.034:
                continue
            before = at
            ticks.append((at, part("tick"), db(-33 + 5 * ((i * 7) % 5) / 4 - 4 * min(1, i / 60))))
        typed = [(at, part("tick"), db(-31 + 2 * ((n * 5) % 3))) for ask in cues["asked"] for n, at in enumerate(ask["keys"]) if n % 2 == 0]
        asked = [moment for ask in cues["asked"] for moment in (
            (ask["sent"], part("send"), db(-17)),
            (ask["up"] + 0.02, part("cardOut"), db(-21)),
            (ask["landed"] - 0.1, part("cardIn"), db(-20)),
        )]
        crowd = cues["pull"] - cues["crowd"]
        parts = [
            *ticks,
            (cues["crowd"] + 0.5, air(crowd - 0.4, 240, 1500, 0.8, 1.6), db(-31)),  # the crowd closes in
            (cues["pull"], air(cues["gone"] - cues["pull"] + 0.05, 420, 3400, 0.9, 1.5), db(-22)),  # and is breathed in
            (cues["gone"] - 0.06, top(bloom), db(-12)),
            (cues["wipe"] + 0.17, air(1.1, 380, 3200, 0.7, 0.6), db(-25)),  # the sun comes up
            (cues["turn"] + 0.3, part("select"), db(-17)),  # the line to ask on
            *typed,
            *asked,
            (cues["name"] + 0.02, part("success"), db(-12)),  # the name: the app's own "verified"
            (cues["home"], part("cardOut"), db(-17)),  # the app, whole
            (cues["landed"] - 0.1, part("cardIn"), db(-18)),
            (cues["url"] + 0.1, top(last), db(-14)),
        ]
    mix = sfx.highpass(bed + sfx.place(parts, total), 35)
    mix[: int(sr * 0.02)] *= np.linspace(0, 1, int(sr * 0.02))
    mix[-int(sr * 0.5):] *= np.linspace(1, 0, int(sr * 0.5)) ** 2
    # One level for both cuts, so the tall one is as loud as the wide one. In the tall one the bloom and the three notes
    # land together and would go over the top: that moment is turned down, smoothly, for about a tenth of a second.
    # `need` is how far each instant has to come down, `least` is the most that is needed anywhere near it, and the
    # two averages round that off, so nothing is clipped and nothing ends up over the ceiling.
    mix = mix * db(LEVEL)
    need = np.minimum(1, db(CEILING) / np.maximum(np.abs(mix), 1e-9))
    near = int(sr * 0.04)
    least = minimum_filter1d(need, 2 * near + 1, mode="nearest")
    held = uniform_filter1d(uniform_filter1d(least, near, mode="nearest"), near, mode="nearest")
    mix = mix * held
    # The same on both sides. Written as two channels here, because a player that splits one into two turns it down.
    both = np.repeat(np.int16(np.clip(mix, -1, 1) * 32767), 2)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(both.tobytes())
    return -20 * float(np.log10(np.min(held)))


def film(base, which, shape, out, silent, scale):
    at, name = FILMS[which]
    width, height = SHAPES[shape]
    target = out / f"{name}-{shape}.mp4"
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=scale)
        said = []
        page.on("pageerror", lambda e: said.append(str(e)[:300]))
        page.on("console", lambda m: said.append(m.text[:300]) if m.type == "error" else None)
        page.on("response", lambda r: said.append(f"{r.status} {r.url}") if r.status >= 400 else None)
        page.goto(f"{base}/{at}?film&shape={shape}")
        page.wait_for_function("window.film && window.film.ready", timeout=30000)
        cues = page.evaluate("window.film.cues")
        frames = round(cues["end"] * FPS)
        sound, turned = [], 0
        if not silent:
            wav = Path(tmp) / "sound.wav"
            turned = score(which, cues, wav)
            sound = ["-i", str(wav)]
        encode = [
            "ffmpeg", "-loglevel", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-c:v", "png", "-i", "-", *sound,
            "-vf", f"scale={width}:{height}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p",
            "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-profile:v", "high", "-x264-params", "aq-mode=3:keyint=120",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv",
            *([] if silent else ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"]),
            "-t", f"{cues['end']:.3f}", "-movflags", "+faststart", str(target),
        ]
        ffmpeg = subprocess.Popen(encode, stdin=subprocess.PIPE)
        camera = page.context.new_cdp_session(page)
        for i in range(frames):
            page.evaluate("t => window.film.seek(t)", i / FPS)
            shot = camera.send("Page.captureScreenshot", {"format": "png", "optimizeForSpeed": True})
            ffmpeg.stdin.write(base64.b64decode(shot["data"]))
            if i % 120 == 0:
                print(f"  {which} {shape}: frame {i} of {frames}", flush=True)
        ffmpeg.stdin.close()
        if ffmpeg.wait() != 0:
            sys.exit(f"ffmpeg stopped while writing {target}")
        browser.close()
    held = f", its loudest moment turned down {turned:.1f} dB" if turned >= 0.05 else ""
    print(f"{target}: {frames} frames, {target.stat().st_size / 1e6:.1f} MB{held}" + (f", said: {said}" if said else ""))
    return said


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("only", nargs="*", choices=[*FILMS, *SHAPES, []], help="gov, ask or with, and wide or tall; all of either when none is given")
    parser.add_argument("--out", type=Path, default=Path(tempfile.gettempdir()) / "america-film")
    parser.add_argument("--silent", action="store_true")
    parser.add_argument("--scale", type=int, default=2, help="how many times its size each frame is taken at before it is reduced")
    args = parser.parse_args()
    if not shutil.which("ffmpeg"):
        sys.exit("This needs ffmpeg.")
    films = [name for name in FILMS if name in args.only] or list(FILMS)
    shapes = [name for name in SHAPES if name in args.only] or list(SHAPES)
    for which in films:
        same_flag(FILMS[which][0])
        same_sky(FILMS[which][0])
    args.out.mkdir(parents=True, exist_ok=True)
    base = serve()
    wrong = [line for which in films for shape in shapes for line in film(base, which, shape, args.out, args.silent, args.scale)]
    if wrong:
        sys.exit(1)


if __name__ == "__main__":
    main()
