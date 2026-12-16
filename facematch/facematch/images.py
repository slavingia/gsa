import json
import math
import os
import subprocess
import sys
from dataclasses import dataclass

from . import decode as child

SCRIPT = os.path.abspath(child.__file__)

JPEG = b"\xff\xd8\xff"
JP2 = b"\x00\x00\x00\x0cjP  \r\n\x87\n"
CODESTREAM = b"\xff\x4f\xff\x51"

CODES = {
    child.UNSUPPORTED: "unsupported_image",
    child.DIMENSIONS: "image_dimensions",
    child.UNDECODABLE: "image_undecodable",
}


class ImageError(Exception):
    def __init__(self, code):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class Picture:
    format: str
    source_width: int
    source_height: int
    width: int
    height: int
    rgb: bytes


def sniff(data):
    if data.startswith(JPEG):
        return "jpeg"
    if data.startswith(JP2) or data.startswith(CODESTREAM):
        return "jpeg2000"
    return None


def decode(data, limits):
    if len(data) > limits.image_bytes:
        raise ImageError("image_too_large")
    if sniff(data) is None:
        raise ImageError("unsupported_image")
    command = [
        sys.executable,
        "-I",
        SCRIPT,
        str(limits.min_side),
        str(limits.max_side),
        str(limits.max_pixels),
        str(limits.model_side),
        str(math.ceil(limits.decode_seconds)),
    ]
    try:
        done = subprocess.run(
            command,
            input=data,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
            timeout=limits.decode_seconds,
            env={},
            cwd="/",
        )
    except subprocess.TimeoutExpired:
        raise ImageError("decode_timeout")
    if done.returncode != 0:
        raise ImageError(CODES.get(done.returncode, "image_undecodable"))
    line, _, rgb = done.stdout.partition(b"\n")
    try:
        header = json.loads(line)
        picture = Picture(rgb=rgb, **header)
    except (ValueError, TypeError):
        raise ImageError("image_undecodable")
    if len(rgb) != picture.width * picture.height * 3:
        raise ImageError("image_undecodable")
    return picture
