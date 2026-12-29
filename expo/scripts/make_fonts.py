"""Cuts America's serif from Newsreader, and the Trump Accounts stand-in's from Instrument Serif.

Both are under the SIL Open Font License (assets/fonts/OFL-Newsreader.txt, OFL-InstrumentSerif.txt). Newsreader is a
variable typeface with an optical size axis. The app needs two fixed cuts of it: one drawn for headlines and one for
a line of 18 to 24 points. Each is pinned here, trimmed to the Latin the app prints, and written to assets/fonts.

    uv run --with fonttools python scripts/make_fonts.py Newsreader[opsz,wght].ttf InstrumentSerif-Regular.ttf

The two files come from github.com/google/fonts, under ofl/newsreader and ofl/instrumentserif.
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

OUT = Path(__file__).resolve().parent.parent / "assets" / "fonts"
# Basic Latin, Latin-1, the dashes, quotes, bullet and ellipsis, the euro and the minus.
LATIN = "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+2010-2015,U+2018-201E,U+2020-2022,U+2026,U+2032-2033,U+2039-203A,U+20AC,U+2122,U+2212"
CUTS = {
    "NewsreaderDisplay": {"opsz": 72, "wght": 450},
    "NewsreaderText": {"opsz": 24, "wght": 500},
}


def trim(font: TTFont) -> TTFont:
    options = subset.Options()
    options.layout_features = ["kern", "liga", "clig", "calt", "lnum", "pnum", "tnum", "locl", "ccmp", "mark", "mkmk"]
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    options.notdef_outline = True
    options.hinting = False
    chooser = subset.Subsetter(options)
    chooser.populate(unicodes=subset.parse_unicodes(LATIN))
    chooser.subset(font)
    return font


def rename(font: TTFont, family: str) -> None:
    for record in list(font["name"].names):
        if record.nameID in (1, 4, 16):
            font["name"].setName(family, record.nameID, record.platformID, record.platEncID, record.langID)
        elif record.nameID == 6:
            font["name"].setName(family.replace(" ", ""), 6, record.platformID, record.platEncID, record.langID)
        elif record.nameID in (2, 17):
            font["name"].setName("Regular", record.nameID, record.platformID, record.platEncID, record.langID)


def main() -> None:
    newsreader, instrument = sys.argv[1:3]
    for name, place in CUTS.items():
        font = instancer.instantiateVariableFont(TTFont(newsreader), place)
        rename(font, name.replace("Newsreader", "Newsreader "))
        trim(font).save(OUT / f"{name}.ttf")
    font = TTFont(instrument)
    trim(font).save(OUT / "InstrumentSerif.ttf")
    for file in sorted(OUT.glob("*.ttf")):
        print(file.name, file.stat().st_size)


if __name__ == "__main__":
    main()
