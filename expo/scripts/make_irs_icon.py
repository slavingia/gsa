"""Draws the IRS stand-in's icon at every size the app and the phone page need: the seal alone on the app's blue.

    uv run --with pillow python scripts/make_irs_icon.py

The seal is assets/marks/irs-seal.png: the eagle, the olive branch and the scales from the IRS's logo, with no
letters beside them, which is how the IRS's own app shows it. Its size and place on the tile are that icon's too.
`Mark` in src/components/marks.tsx and `Seals` in src/login/marks.tsx draw the same tile inside the apps.
Change them together. The source ledger says where the seal and the blue were read.
"""
from pathlib import Path

from PIL import Image, ImageDraw

EXPO = Path(__file__).resolve().parent.parent
BLUE = (0x00, 0x4C, 0x97)
WIDE = 715 / 1024  # how much of the tile's width the seal takes
CENTRE = (501.5 / 1024, 511 / 1024)  # where its middle sits: a little left of the tile's, as the eagle leans right
OVER = 4  # corners are drawn this many times larger, then reduced


def icon(size: int, wide: float = WIDE) -> Image.Image:
    seal = Image.open(EXPO / "assets/marks/irs-seal.png").convert("RGBA")
    width = round(size * wide)
    seal = seal.resize((width, round(width * seal.height / seal.width)), Image.LANCZOS)
    image = Image.new("RGB", (size, size), BLUE)
    image.paste(seal, (round(size * CENTRE[0] - seal.width / 2), round(size * CENTRE[1] - seal.height / 2)), seal)
    return image


def rounded(image: Image.Image, radius: float) -> Image.Image:
    size = image.width
    mask = Image.new("L", (size * OVER, size * OVER), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * OVER - 1, size * OVER - 1], radius=radius * OVER, fill=255)
    out = image.convert("RGBA")
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def main() -> None:
    icon(1024).save(EXPO / "irs/assets/icon.png")
    rounded(icon(196), 196 * 0.2).save(EXPO / "irs/assets/favicon.png")
    rounded(icon(512), 512 * 0.2).save(EXPO / "irs/assets/splash-icon.png")
    # Android masks the icon itself, so the seal is drawn smaller, inside the part every mask keeps.
    icon(1024, 0.46).save(EXPO / "irs/assets/android-icon-foreground.png")
    icon(180).save(EXPO / "irs/public/apple-touch-icon.png")
    icon(180).save(EXPO / "phone/irs.png")


if __name__ == "__main__":
    main()
