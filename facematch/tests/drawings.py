import io

from PIL import Image, ImageDraw

SIZE = (240, 320)

PEOPLE = {
    "ana": {"skin": (224, 172, 140), "hair": (40, 28, 20), "wall": (200, 210, 225), "face": (60, 70, 180, 250), "fringe": 110},
    "ben": {"skin": (120, 84, 60), "hair": (230, 225, 215), "wall": (60, 70, 90), "face": (40, 110, 200, 300), "fringe": 150},
    "cho": {"skin": (240, 208, 180), "hair": (150, 60, 30), "wall": (120, 160, 120), "face": (90, 40, 210, 200), "fringe": 70},
}


def draw(name, shift=0):
    person = PEOPLE[name]
    image = Image.new("RGB", SIZE, person["wall"])
    pen = ImageDraw.Draw(image)
    left, top, right, bottom = person["face"]
    left, right = left + shift, right + shift
    pen.ellipse((left - 14, top - 24, right + 14, person["fringe"] + 60), fill=person["hair"])
    pen.ellipse((left, top, right, bottom), fill=person["skin"])
    middle = (left + right) // 2
    eyes = top + (bottom - top) // 3
    for x in (middle - 28, middle + 28):
        pen.ellipse((x - 8, eyes - 5, x + 8, eyes + 5), fill=(250, 250, 250))
        pen.ellipse((x - 3, eyes - 3, x + 3, eyes + 3), fill=(20, 20, 20))
    pen.arc((middle - 26, bottom - 70, middle + 26, bottom - 34), 20, 160, fill=(120, 40, 40), width=3)
    pen.rectangle((left - 30, bottom + 6, right + 30, SIZE[1]), fill=person["hair"])
    return image


def encoded(image, kind, **options):
    out = io.BytesIO()
    image.save(out, kind, **options)
    return out.getvalue()


def jpeg(name, shift=0, quality=88):
    return encoded(draw(name, shift), "JPEG", quality=quality)


def jp2(name, shift=0):
    return encoded(draw(name, shift), "JPEG2000")


def codestream(name):
    return encoded(draw(name), "JPEG2000", no_jp2=True)


def flat(colour=(128, 128, 128)):
    return encoded(Image.new("RGB", SIZE, colour), "JPEG")
