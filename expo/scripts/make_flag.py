"""Draws America's icon, the flag corner to corner, at every size the app and the phone page need.

    uv run --with pillow python scripts/make_flag.py

The geometry is the same as `AmericaTile` in src/components/america/mark.tsx: thirteen stripes, and fifty stars in
a union half the tile wide. It also writes the small flag that goes before the name, the same drawing as `Flag`
there. Change them together.
"""
import math
from pathlib import Path

from PIL import Image, ImageDraw

EXPO = Path(__file__).resolve().parent.parent
RED = (0xB3, 0x19, 0x42)
BLUE = (0x0A, 0x31, 0x61)
WHITE = (255, 255, 255)
INK = (0x0D, 0x14, 0x24)
OVER = 4  # drawn this many times larger, then reduced, so the stars keep their points


def star(cx: float, cy: float, r: float) -> list[tuple[float, float]]:
    points = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        reach = r * 0.382 if i % 2 else r
        points.append((cx + reach * math.cos(a), cy + reach * math.sin(a)))
    return points


def flag(size: int) -> Image.Image:
    n = size * OVER
    image = Image.new("RGB", (n, n), WHITE)
    draw = ImageDraw.Draw(image)
    stripe = n / 13
    for i in range(0, 13, 2):
        draw.rectangle([0, round(i * stripe), n, round((i + 1) * stripe) - 1], fill=RED)
    w, h = n * 0.5, round(stripe * 7)
    draw.rectangle([0, 0, round(w) - 1, h - 1], fill=BLUE)
    for row in range(9):
        for i in range(5 if row % 2 else 6):
            x = w / 12 * (2 + 2 * i if row % 2 else 1 + 2 * i)
            draw.polygon(star(x, h / 10 * (1 + row), h * 0.0616), fill=WHITE)
    return image.resize((size, size), Image.LANCZOS)


def rounded(image: Image.Image, radius: float) -> Image.Image:
    size = image.width
    mask = Image.new("L", (size * OVER, size * OVER), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * OVER - 1, size * OVER - 1], radius=radius * OVER, fill=255)
    out = image.convert("RGBA")
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def small() -> str:
    """The flag as it sits before the name, three wide by two high, for the page that plays the phone. The same
    drawing as `Flag` in mark.tsx: a 30 by 20 box, a union two fifths of the width, the corners eased."""
    w, h, stripe = 30, 20, 20 / 13
    stripes = "".join(f"M0 {2 * i * stripe:.3f}H{w}v{stripe:.3f}H0Z" for i in range(7))
    fw, fh = w * 0.4, stripe * 7
    stars = ""
    for row in range(9):
        for i in range(5 if row % 2 else 6):
            points = star(fw / 12 * (2 + 2 * i if row % 2 else 1 + 2 * i), fh / 10 * (1 + row), fh * 0.0616)
            stars += "M" + "L".join(f"{x:.2f} {y:.2f}" for x, y in points) + "Z"
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 20"><clipPath id="edge"><rect width="30" height="20" rx="1.8"/></clipPath>'
        f'<g clip-path="url(#edge)"><rect width="30" height="20" fill="#fff"/><path d="{stripes}" fill="#B31942"/>'
        f'<rect width="{fw:.3f}" height="{fh:.3f}" fill="#0A3161"/><path d="{stars}" fill="#fff"/></g></svg>\n'
    )


def banner(width: int, edge: bool = False) -> Image.Image:
    """The flag as `Flag` in mark.tsx draws it, three wide by two high with its corners eased, drawn `width` wide.
    `edge` adds the hairline `Flag` draws on a light ground, so the white stripes do not run into the page."""
    n = width * OVER
    w, h = n, n * 2 / 3
    image = Image.new("RGBA", (round(w), round(h)), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle([0, 0, round(w) - 1, round(h) - 1], radius=w * 1.8 / 30, fill=WHITE)
    stripe = h / 13
    body = Image.new("RGBA", image.size, (0, 0, 0, 0))
    paint = ImageDraw.Draw(body)
    for i in range(0, 13, 2):
        paint.rectangle([0, round(i * stripe), round(w), round((i + 1) * stripe) - 1], fill=RED)
    fw, fh = w * 0.4, round(stripe * 7)
    paint.rectangle([0, 0, round(fw) - 1, fh - 1], fill=BLUE)
    for row in range(9):
        for i in range(5 if row % 2 else 6):
            x = fw / 12 * (2 + 2 * i if row % 2 else 1 + 2 * i)
            paint.polygon(star(x, fh / 10 * (1 + row), fh * 0.0616), fill=WHITE)
    mask = Image.new("L", image.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, round(w) - 1, round(h) - 1], radius=w * 1.8 / 30, fill=255)
    image.paste(body, (0, 0), Image.composite(body, Image.new("RGBA", image.size, (0, 0, 0, 0)), mask))
    if edge:
        line = Image.new("RGBA", image.size, (0, 0, 0, 0))
        inset = 0.25 / 30 * w
        ImageDraw.Draw(line).rounded_rectangle(
            [inset, inset, w - 1 - inset, h - 1 - inset], radius=w * 1.6 / 30, outline=(13, 20, 36, round(255 * 0.16)), width=max(1, round(0.5 / 30 * w))
        )
        image = Image.alpha_composite(image, line)
    return image


def mark(size: int = 100, dark: bool = True) -> Image.Image:
    """The production app's mark, “Login with America”, as a lockup: “Login with” in Helvetica Neue, small and centred,
    over America's mark as `AmericaMark` lays it out (the flag 1.45 of `size` wide, 0.4 of `size` of room, then
    “America” in the serif at 1.16 of `size`, its letters centred on the flag). `dark` is for a dark ground: the
    words are white and the flag has no edge. On a light ground the words are the page's ink (`PAPER.title` in
    src/look.ts) and the flag has its hairline. The production app's launch image, its web boot mark and its first
    frame are this picture, one for each look, the same size and place."""
    from PIL import ImageFont

    font = ImageFont.truetype(str(EXPO / "assets/fonts/NewsreaderDisplay.ttf"), round(size * 1.16 * OVER))
    # “Login with” is in Helvetica Neue Medium (Sahil, 2026-12-30, on PR #114: “the login with font can be helvetica neue
    # or something like that to distinguish from logo”), a sans, so it reads as a label and the serif “America” as the
    # name. The font is macOS's own and is only rasterised into the picture here, never shipped.
    small = ImageFont.truetype("/System/Library/Fonts/HelveticaNeue.ttc", round(size * 0.58 * OVER), index=10)
    flag_image = banner(round(size * 1.45), edge=not dark)
    left, top, right, bottom = font.getbbox("America")
    gap = round(size * 0.4 * OVER)
    height = max(flag_image.height, bottom - top)
    ink = WHITE if dark else INK
    line = Image.new("RGBA", (flag_image.width + gap + right - left, height), (255, 255, 255, 0))
    line.paste(flag_image, (0, (height - flag_image.height) // 2), flag_image)
    ImageDraw.Draw(line).text((flag_image.width + gap - left, (height - (bottom - top)) // 2 - top), "America", font=font, fill=ink)
    sl, st, sr, sb = small.getbbox("Login with")
    room = round(size * 0.34 * OVER)
    canvas = Image.new("RGBA", (line.width, (sb - st) + room + line.height), (255, 255, 255, 0))
    ImageDraw.Draw(canvas).text(((line.width - (sr - sl)) // 2 - sl, -st), "Login with", font=small, fill=ink)
    canvas.paste(line, (0, (sb - st) + room), line)
    return canvas.resize((canvas.width // OVER, canvas.height // OVER), Image.LANCZOS)


def main() -> None:
    flag(1024).save(EXPO / "america/assets/icon.png")
    rounded(flag(196), 196 * 0.22).save(EXPO / "america/assets/favicon.png")
    rounded(flag(512), 512 * 0.22).save(EXPO / "america/assets/splash-icon.png")
    # Android masks the icon itself, so the flag sits whole inside the part every mask keeps.
    tile = rounded(flag(600), 600 * 0.16)
    canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    canvas.paste(tile, (212, 212), tile)
    canvas.save(EXPO / "america/assets/android-icon-foreground.png")
    flag(180).save(EXPO / "america/public/apple-touch-icon.png")
    flag(180).save(EXPO / "phone/america.png")
    # The mark the app prints for itself on a card or a row, where a seal would go.
    rounded(flag(192), 192 * 0.2).save(EXPO / "assets/marks/america.png")
    # The flag before the name, on the computer's pages.
    (EXPO / "phone/flag.svg").write_text(small())
    # The production America app's launch mark, for each look (`WORDMARK` in src/login/marks.tsx is its height over its
    # width, the same for both). White for the dark look, the page's ink for the light one.
    for name, dark in (("america-white.png", True), ("america-ink.png", False)):
        picture = mark(144, dark)
        picture.save(EXPO / "assets/marks" / name)
        print(f"{name} {picture.width}x{picture.height}, WORDMARK = {picture.height}/{picture.width}")


if __name__ == "__main__":
    main()
