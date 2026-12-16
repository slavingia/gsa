import hashlib

from . import Face
from ..config import ConfigError


def digest(path):
    sha = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            sha.update(block)
    return sha.hexdigest()[:16]


class SFace:
    name = "sface"

    def __init__(self, cv2, numpy, model_path, detector_path, side):
        self.cv2 = cv2
        self.numpy = numpy
        self.detector = cv2.FaceDetectorYN.create(detector_path, "", (side, side), 0.9, 0.3, 50)
        self.recognizer = cv2.FaceRecognizerSF.create(model_path, "")
        self.version = f"sface-{digest(model_path)}+yunet-{digest(detector_path)}+opencv-{cv2.__version__}"

    def find(self, picture):
        rgb = self.numpy.frombuffer(picture.rgb, dtype=self.numpy.uint8)
        bgr = self.cv2.cvtColor(rgb.reshape(picture.height, picture.width, 3), self.cv2.COLOR_RGB2BGR)
        self.detector.setInputSize((picture.width, picture.height))
        _, found = self.detector.detect(bgr)
        if found is None or len(found) == 0:
            return None
        row = max(found, key=lambda face: face[2] * face[3])
        aligned = self.recognizer.alignCrop(bgr, row)
        feature = self.recognizer.feature(aligned)
        box = tuple(int(value) for value in row[:4])
        return Face(embedding=feature, box=box, confidence=float(row[14]))

    def score(self, reference, probe):
        return float(
            self.recognizer.match(reference.embedding, probe.embedding, self.cv2.FaceRecognizerSF_FR_COSINE)
        )


def build(config):
    if not config.model_path or not config.detector_path:
        raise ConfigError("sface needs FACEMATCH_MODEL_PATH and FACEMATCH_DETECTOR_PATH")
    try:
        import cv2
        import numpy
    except ImportError:
        raise ConfigError("sface needs the 'sface' extra: opencv-python-headless and numpy")
    return SFace(cv2, numpy, config.model_path, config.detector_path, config.limits.model_side)
