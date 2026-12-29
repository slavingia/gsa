"""Draws the icons of the VA and Utah stand-ins at every size the apps and the phone page need.

    uv run --with pillow --with fonttools --with brotli python scripts/make_agency_icons.py

The VA's is the two letters in white on a flat blue, which is what the VA's own app shows. They are set here in Source
Sans Bold and are not a copy of the VA's lettering. Utah's is the Department of Workforce Services' site icon, from
assets/marks/dws.png, on white. The source ledger says where both were read.
"""
import io
from pathlib import Path

from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont

EXPO = Path(__file__).resolve().parent.parent
BLUE = (0x00, 0x3E, 0x73)


def bold(size: int) -> ImageFont.FreeTypeFont:
    font = TTFont(EXPO / "assets/fonts/sourcesans3-bold.woff2")
    font.flavor = None
    plain = io.BytesIO()
    font.save(plain)
    plain.seek(0)
    return ImageFont.truetype(plain, size)


def va(size: int, wide: float = 0.78) -> Image.Image:
    image = Image.new("RGB", (1024, 1024), BLUE)
    draw = ImageDraw.Draw(image)
    face = bold(1000)
    left, top, right, bottom = draw.textbbox((0, 0), "VA", font=face)
    face = bold(round(1000 * 1024 * wide / (right - left)))
    draw.text((512, 512), "VA", font=face, fill="white", anchor="mm")
    left, top, right, bottom = draw.textbbox((512, 512), "VA", font=face, anchor="mm")
    image.paste(BLUE, (0, 0, 1024, 1024))
    draw.text((512 + 512 - (left + right) / 2, 512 + 512 - (top + bottom) / 2), "VA", font=face, fill="white", anchor="mm")
    return image.resize((size, size), Image.LANCZOS)


def utah(size: int, wide: float = 0.8) -> Image.Image:
    mark = Image.open(EXPO / "assets/marks/dws.png").convert("RGBA")
    mark = mark.crop(mark.getbbox())
    scale = size * wide / max(mark.size)
    mark = mark.resize((round(mark.width * scale), round(mark.height * scale)), Image.LANCZOS)
    image = Image.new("RGB", (size, size), "white")
    image.paste(mark, ((size - mark.width) // 2, (size - mark.height) // 2), mark)
    return image


def rounded(image: Image.Image) -> Image.Image:
    size = image.width
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * 4 - 1, size * 4 - 1], radius=size * 0.8, fill=255)
    out = image.convert("RGBA")
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


for app, icon in (("va", va), ("utah", utah)):
    icon(1024).save(EXPO / app / "assets/icon.png")
    rounded(icon(196)).save(EXPO / app / "assets/favicon.png")
    rounded(icon(512)).save(EXPO / app / "assets/splash-icon.png")
    icon(1024, 0.5).save(EXPO / app / "assets/android-icon-foreground.png")
    icon(180).save(EXPO / app / "public/apple-touch-icon.png")
    icon(180).save(EXPO / "phone" / f"{app}.png")
