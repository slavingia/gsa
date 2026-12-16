import io
import json
import resource
import sys
import warnings

from PIL import Image, ImageOps

UNSUPPORTED = 3
DIMENSIONS = 4
UNDECODABLE = 5

FORMATS = {"JPEG": "jpeg", "JPEG2000": "jpeg2000"}


def confine(seconds):
    resource.setrlimit(resource.RLIMIT_CPU, (seconds, seconds))
    resource.setrlimit(resource.RLIMIT_FSIZE, (0, 0))
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))


def main(argv):
    min_side, max_side, max_pixels, model_side, seconds = (int(value) for value in argv)
    confine(seconds)
    data = sys.stdin.buffer.read()
    Image.MAX_IMAGE_PIXELS = max_pixels
    warnings.simplefilter("error", Image.DecompressionBombWarning)
    try:
        image = Image.open(io.BytesIO(data), formats=list(FORMATS))
    except (Image.DecompressionBombError, Image.DecompressionBombWarning):
        return DIMENSIONS
    except Exception:
        return UNSUPPORTED
    width, height = image.size
    if min(width, height) < min_side or max(width, height) > max_side or width * height > max_pixels:
        return DIMENSIONS
    try:
        image.load()
        upright = ImageOps.exif_transpose(image)
        picture = upright.convert("RGB")
        picture.thumbnail((model_side, model_side))
    except Exception:
        return UNDECODABLE
    header = {
        "format": FORMATS[image.format],
        "source_width": width,
        "source_height": height,
        "width": picture.width,
        "height": picture.height,
    }
    out = sys.stdout.buffer
    out.write(json.dumps(header).encode() + b"\n")
    out.write(picture.tobytes())
    out.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
