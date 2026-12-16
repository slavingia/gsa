import base64
import http.client
import json
import threading
import unittest

from facematch import config as settings
from facematch import models
from facematch.server import STATUS, build
from tests import drawings

KEY = "k" * 40
FIELDS = {
    "match",
    "score",
    "threshold",
    "threshold_evidence",
    "model",
    "model_version",
    "reference_face_found",
    "probe_face_found",
    "quality",
    "milliseconds",
}


def environment(**extra):
    env = {
        "FACEMATCH_KEY": KEY,
        "FACEMATCH_PORT": "8795",
        "FACEMATCH_MODEL": "fixture",
        "FACEMATCH_ALLOW_FIXTURE": "1",
        "FACEMATCH_THRESHOLD": "0.9",
        "FACEMATCH_THRESHOLD_EVIDENCE": "test double, no evaluation",
    }
    env.update(extra)
    return {name: value for name, value in env.items() if value is not None}


def body(reference, probe):
    return json.dumps(
        {
            "reference": {"data": base64.b64encode(reference).decode()},
            "probe": {"data": base64.b64encode(probe).decode()},
        }
    )


class Service(unittest.TestCase):
    env = environment()

    @classmethod
    def setUpClass(cls):
        config = settings.load(cls.env)
        object.__setattr__(config, "port", 0)
        cls.lines = []
        cls.server = build(config, models.load(config), log=cls.lines.append)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()

    def send(self, method, path, payload=None, key=KEY, kind="application/json", headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.server.server_port, timeout=20)
        sent = dict(headers or {})
        if key is not None:
            sent["Authorization"] = f"Bearer {key}"
        if kind is not None and payload is not None:
            sent["Content-Type"] = kind
        connection.request(method, path, body=payload, headers=sent)
        response = connection.getresponse()
        raw = response.read()
        connection.close()
        return response.status, json.loads(raw) if raw else None

    def compare(self, reference, probe):
        return self.send("POST", "/v1/compare", body(reference, probe))


class Comparing(Service):
    def test_the_same_drawn_face_in_jpeg2000_and_jpeg_matches(self):
        status, answer = self.compare(drawings.jp2("ana"), drawings.jpeg("ana", shift=6, quality=70))
        self.assertEqual(status, 200)
        self.assertEqual(set(answer), FIELDS)
        self.assertTrue(answer["match"])
        self.assertGreaterEqual(answer["score"], 0.9)
        self.assertEqual(answer["threshold"], 0.9)
        self.assertEqual((answer["model"], answer["model_version"]), ("fixture", "not-a-face-model"))
        self.assertEqual(answer["quality"]["reference"]["format"], "jpeg2000")
        self.assertEqual(answer["quality"]["probe"]["format"], "jpeg")

    def test_two_different_drawn_faces_do_not_match(self):
        status, answer = self.compare(drawings.jp2("ana"), drawings.jpeg("ben"))
        self.assertEqual(status, 200)
        self.assertFalse(answer["match"])
        self.assertLess(answer["score"], 0.9)
        self.assertTrue(answer["reference_face_found"] and answer["probe_face_found"])

    def test_a_selfie_with_no_face_is_no_match_and_has_no_score(self):
        status, answer = self.compare(drawings.jp2("cho"), drawings.flat())
        self.assertEqual(status, 200)
        self.assertEqual((answer["match"], answer["score"]), (False, None))
        self.assertEqual((answer["reference_face_found"], answer["probe_face_found"]), (True, False))

    def test_a_portrait_with_no_face_is_no_match(self):
        _, answer = self.compare(drawings.flat(), drawings.jpeg("cho"))
        self.assertEqual((answer["match"], answer["reference_face_found"]), (False, False))

    def test_an_unreadable_selfie_is_refused_with_its_code(self):
        status, answer = self.compare(drawings.jp2("ana"), drawings.jpeg("ana")[:900])
        self.assertEqual((status, answer), (422, {"error": "image_undecodable"}))

    def test_a_png_is_refused(self):
        png = drawings.encoded(drawings.draw("ana"), "PNG")
        self.assertEqual(self.compare(png, drawings.jpeg("ana")), (422, {"error": "unsupported_image"}))


class Guarding(Service):
    def test_no_key_is_refused(self):
        self.assertEqual(self.send("POST", "/v1/compare", "{}", key=None), (401, {"error": "unauthorized"}))

    def test_a_wrong_key_is_refused(self):
        self.assertEqual(self.send("POST", "/v1/compare", "{}", key="x" * 40), (401, {"error": "unauthorized"}))

    def test_a_key_sent_without_the_bearer_scheme_is_refused(self):
        status, answer = self.send("POST", "/v1/compare", "{}", key=None, headers={"Authorization": KEY})
        self.assertEqual((status, answer), (401, {"error": "unauthorized"}))

    def test_a_body_that_is_not_json_is_refused(self):
        self.assertEqual(self.send("POST", "/v1/compare", "reference=1"), (400, {"error": "malformed"}))

    def test_a_missing_image_is_refused(self):
        payload = json.dumps({"reference": {"data": "AAAA"}})
        self.assertEqual(self.send("POST", "/v1/compare", payload), (400, {"error": "malformed"}))

    def test_base64_with_stray_characters_is_refused(self):
        payload = json.dumps({"reference": {"data": "@@@"}, "probe": {"data": "@@@"}})
        self.assertEqual(self.send("POST", "/v1/compare", payload), (400, {"error": "malformed"}))

    def test_another_content_type_is_refused(self):
        status, answer = self.send("POST", "/v1/compare", "{}", kind="text/plain")
        self.assertEqual((status, answer), (415, {"error": "unsupported_media_type"}))

    def test_a_body_over_the_limit_is_refused_by_its_declared_length(self):
        status, answer = self.send("POST", "/v1/compare", "{}", headers={"Content-Length": str(64 * 1024 * 1024)})
        self.assertEqual((status, answer), (413, {"error": "request_too_large"}))

    def test_an_unknown_path_is_refused(self):
        self.assertEqual(self.send("POST", "/v1/enroll", "{}"), (404, {"error": "not_found"}))
        self.assertEqual(self.send("GET", "/v1/compare"), (404, {"error": "not_found"}))

    def test_other_methods_are_refused(self):
        self.assertEqual(self.send("DELETE", "/v1/compare"), (405, {"error": "method_not_allowed"}))

    def test_health_needs_no_key_and_says_nothing_secret(self):
        status, answer = self.send("GET", "/healthz", key=None)
        self.assertEqual(status, 200)
        self.assertEqual(answer, {"ok": True, "ready": True, "model": "fixture", "model_version": "not-a-face-model"})

    def test_every_error_code_has_one_status(self):
        self.assertEqual(len(STATUS), len(set(STATUS)))
        for code in ("unauthorized", "not_configured", "image_too_large", "decode_timeout", "busy"):
            self.assertIn(code, STATUS)


class Logging(Service):
    def test_the_log_has_the_path_and_status_and_none_of_the_request(self):
        reference = drawings.jp2("ben")
        probe = drawings.jpeg("ben")
        self.lines.clear()
        self.compare(reference, probe)
        self.send("POST", "/v1/compare", "{}", key="secret-wrong-key-" + "z" * 30)
        text = "\n".join(self.lines)
        self.assertIn("POST /v1/compare 200", text)
        self.assertIn("POST /v1/compare 401 unauthorized", text)
        self.assertNotIn(base64.b64encode(reference).decode()[:40], text)
        self.assertNotIn(base64.b64encode(probe).decode()[:40], text)
        self.assertNotIn("secret-wrong-key", text)
        self.assertNotIn(KEY, text)
        self.assertNotIn("score", text)


class WithoutThreshold(Service):
    env = environment(FACEMATCH_THRESHOLD=None)

    def test_comparisons_are_refused_until_a_threshold_is_set(self):
        status, answer = self.compare(drawings.jp2("ana"), drawings.jpeg("ana"))
        self.assertEqual((status, answer), (503, {"error": "not_configured"}))

    def test_health_says_it_is_not_ready(self):
        self.assertFalse(self.send("GET", "/healthz", key=None)[1]["ready"])


class WithoutEvidence(Service):
    env = environment(FACEMATCH_THRESHOLD_EVIDENCE=None)

    def test_a_threshold_with_no_named_evaluation_is_refused(self):
        status, answer = self.compare(drawings.jp2("ana"), drawings.jpeg("ana"))
        self.assertEqual((status, answer), (503, {"error": "not_configured"}))


class Starting(unittest.TestCase):
    def refused(self, **extra):
        with self.assertRaises(settings.ConfigError) as raised:
            models.load(settings.load(environment(**extra)))
        return str(raised.exception)

    def test_it_listens_on_this_machine_only_unless_told_otherwise(self):
        self.assertEqual(settings.load(environment()).host, "127.0.0.1")

    def test_a_short_key_is_refused(self):
        self.assertIn("at least 32", self.refused(FACEMATCH_KEY="short"))

    def test_no_key_is_refused(self):
        self.assertIn("at least 32", self.refused(FACEMATCH_KEY=None))

    def test_the_test_double_does_not_load_unless_explicitly_allowed(self):
        self.assertIn("FACEMATCH_ALLOW_FIXTURE", self.refused(FACEMATCH_ALLOW_FIXTURE=None))

    def test_no_model_is_refused(self):
        self.assertIn("FACEMATCH_MODEL", self.refused(FACEMATCH_MODEL=None))

    def test_an_unknown_model_is_refused(self):
        self.assertIn("FACEMATCH_MODEL", self.refused(FACEMATCH_MODEL="arcface"))

    def test_sface_without_its_files_is_refused(self):
        self.assertIn("FACEMATCH_MODEL_PATH", self.refused(FACEMATCH_MODEL="sface"))

    def test_a_threshold_that_is_not_a_number_is_refused(self):
        self.assertIn("FACEMATCH_THRESHOLD", self.refused(FACEMATCH_THRESHOLD="high"))


if __name__ == "__main__":
    unittest.main()
