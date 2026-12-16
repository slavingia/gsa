import dataclasses
import io
import os
import tempfile
import unittest

from PIL import Image

from facematch.config import Limits
from facematch.images import ImageError, decode, sniff
from tests import drawings


def refusal(data, limits=Limits()):
    try:
        decode(data, limits)
    except ImageError as error:
        return error.code
    return None


class Decoding(unittest.TestCase):
    def test_jpeg_is_decoded_to_rgb(self):
        picture = decode(drawings.jpeg("ana"), Limits())
        self.assertEqual((picture.format, picture.width, picture.height), ("jpeg", 240, 320))
        self.assertEqual(len(picture.rgb), 240 * 320 * 3)

    def test_jpeg2000_in_a_jp2_file_is_decoded(self):
        picture = decode(drawings.jp2("ana"), Limits())
        self.assertEqual((picture.format, picture.source_width, picture.source_height), ("jpeg2000", 240, 320))

    def test_a_bare_jpeg2000_codestream_is_decoded(self):
        data = drawings.codestream("ana")
        self.assertEqual(sniff(data), "jpeg2000")
        self.assertEqual(decode(data, Limits()).format, "jpeg2000")

    def test_a_large_picture_is_shrunk_for_the_model_and_its_real_size_is_kept(self):
        big = drawings.encoded(drawings.draw("ben").resize((1200, 1600)), "JPEG")
        picture = decode(big, Limits())
        self.assertEqual((picture.source_width, picture.source_height), (1200, 1600))
        self.assertEqual(max(picture.width, picture.height), 640)

    def test_a_sideways_photo_is_turned_upright(self):
        image = drawings.draw("cho").rotate(90, expand=True)
        exif = Image.Exif()
        exif[0x0112] = 8
        out = io.BytesIO()
        image.save(out, "JPEG", exif=exif)
        picture = decode(out.getvalue(), Limits())
        self.assertEqual((picture.width, picture.height), (240, 320))


class Refusals(unittest.TestCase):
    def test_png_is_refused_before_any_decoder_runs(self):
        self.assertEqual(refusal(drawings.encoded(drawings.draw("ana"), "PNG")), "unsupported_image")

    def test_text_is_refused(self):
        self.assertEqual(refusal(b"not a picture at all"), "unsupported_image")

    def test_a_jpeg_header_with_nothing_behind_it_is_refused(self):
        self.assertIn(refusal(b"\xff\xd8\xff\xe0" + b"\x00" * 64), ("unsupported_image", "image_undecodable"))

    def test_a_truncated_jpeg_is_refused(self):
        self.assertEqual(refusal(drawings.jpeg("ana")[:900]), "image_undecodable")

    def test_a_truncated_jpeg2000_is_refused(self):
        self.assertIn(refusal(drawings.jp2("ana")[:400]), ("unsupported_image", "image_undecodable"))

    def test_too_many_bytes_is_refused_without_decoding(self):
        limits = dataclasses.replace(Limits(), image_bytes=1000)
        self.assertEqual(refusal(drawings.jpeg("ana"), limits), "image_too_large")

    def test_a_tiny_picture_is_refused(self):
        tiny = drawings.encoded(drawings.draw("ana").resize((48, 64)), "JPEG")
        self.assertEqual(refusal(tiny), "image_dimensions")

    def test_a_picture_wider_than_the_limit_is_refused(self):
        limits = dataclasses.replace(Limits(), max_side=200)
        self.assertEqual(refusal(drawings.jp2("ana"), limits), "image_dimensions")

    def test_more_pixels_than_the_limit_is_refused(self):
        limits = dataclasses.replace(Limits(), max_pixels=10_000)
        self.assertEqual(refusal(drawings.jpeg("ana"), limits), "image_dimensions")

    def test_a_decode_that_overruns_its_time_is_stopped(self):
        limits = dataclasses.replace(Limits(), decode_seconds=0.0001)
        self.assertEqual(refusal(drawings.jp2("ana"), limits), "decode_timeout")


class NothingKept(unittest.TestCase):
    def test_decoding_writes_no_file(self):
        with tempfile.TemporaryDirectory() as folder:
            before = os.environ.get("TMPDIR")
            os.environ["TMPDIR"] = folder
            try:
                decode(drawings.jp2("ana"), Limits())
                decode(drawings.jpeg("ben"), Limits())
            finally:
                if before is None:
                    del os.environ["TMPDIR"]
                else:
                    os.environ["TMPDIR"] = before
            self.assertEqual(os.listdir(folder), [])


if __name__ == "__main__":
    unittest.main()
