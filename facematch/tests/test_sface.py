import os
import unittest

from facematch import config as settings
from facematch import models
from facematch.config import Limits
from facematch.images import decode

MODEL = os.environ.get("FACEMATCH_MODEL_PATH")
DETECTOR = os.environ.get("FACEMATCH_DETECTOR_PATH")
PHOTOS = os.environ.get("FACEMATCH_TEST_PHOTOS")

try:
    import cv2
except ImportError:
    cv2 = None

WHY = "never run in this repository: needs OpenCV, the SFace and YuNet files, and photos the operator supplies"


@unittest.skipUnless(cv2 and MODEL and DETECTOR and PHOTOS, WHY)
class RealModel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        env = {"FACEMATCH_MODEL": "sface", "FACEMATCH_MODEL_PATH": MODEL, "FACEMATCH_DETECTOR_PATH": DETECTOR}
        cls.model = models.load(settings.load(env, service=False))

    def face(self, name):
        with open(os.path.join(PHOTOS, name), "rb") as handle:
            return self.model.find(decode(handle.read(), Limits()))

    def test_one_person_scores_higher_against_themselves_than_against_another(self):
        reference, same, other = self.face("reference.jpg"), self.face("same.jpg"), self.face("other.jpg")
        self.assertIsNotNone(reference)
        self.assertGreater(self.model.score(reference, same), self.model.score(reference, other))

    def test_the_version_names_the_exact_files(self):
        self.assertRegex(self.model.version, r"^sface-[0-9a-f]{16}\+yunet-[0-9a-f]{16}\+opencv-")


if __name__ == "__main__":
    unittest.main()
