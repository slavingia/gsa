import os
import tempfile
import unittest

from facematch import config as settings
from facematch import models
from facematch.evaluate import run, threshold_for
from tests import drawings
from tests.test_server import environment


def folder(root):
    for name in drawings.PEOPLE:
        os.mkdir(os.path.join(root, name))
        with open(os.path.join(root, name, "reference.jp2"), "wb") as handle:
            handle.write(drawings.jp2(name))
        with open(os.path.join(root, name, "probe-1.jpg"), "wb") as handle:
            handle.write(drawings.jpeg(name, shift=6, quality=70))
        with open(os.path.join(root, name, "probe-2.jpg"), "wb") as handle:
            handle.write(drawings.jpeg(name, shift=-4))
    with open(os.path.join(root, "cho", "probe-3.jpg"), "wb") as handle:
        handle.write(drawings.flat())
    with open(os.path.join(root, "groups.csv"), "w") as handle:
        handle.write("identity,group\nana,first\nben,first\ncho,second\n")


class Evaluating(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.config = settings.load(environment(), service=False)
        cls.model = models.load(cls.config)
        with tempfile.TemporaryDirectory() as root:
            folder(root)
            cls.report = run(root, 0.9, cls.config, cls.model)

    def test_it_counts_every_genuine_and_impostor_pair(self):
        overall = self.report["overall"]
        self.assertEqual(self.report["identities"], 3)
        self.assertEqual(overall["genuine_comparisons"], 7)
        self.assertEqual(overall["impostor_comparisons"], 12)

    def test_a_probe_with_no_face_counts_as_a_false_non_match(self):
        overall = self.report["overall"]
        self.assertEqual(overall["no_face_in_genuine_pairs"], 1)
        self.assertAlmostEqual(overall["false_non_match_rate"], 1 / 7)
        self.assertEqual(overall["false_match_rate"], 0)

    def test_it_reports_each_group_against_the_same_threshold(self):
        groups = self.report["groups"]
        self.assertEqual(groups["first"]["false_non_match_rate"], 0)
        self.assertAlmostEqual(groups["second"]["false_non_match_rate"], 1 / 3)
        self.assertEqual(groups["first"]["impostor_comparisons"], 4)
        self.assertIsNone(groups["second"]["false_match_rate"])

    def test_it_says_how_small_a_false_match_rate_the_set_can_show(self):
        self.assertAlmostEqual(self.report["smallest_false_match_rate_this_set_can_show"], 1 / 12)
        self.assertIsNone(self.report["thresholds_at_false_match_rate"]["0.0001"])

    def test_no_summary_is_given_without_a_threshold(self):
        with tempfile.TemporaryDirectory() as root:
            folder(root)
            self.assertNotIn("overall", run(root, None, self.config, self.model))


class Thresholds(unittest.TestCase):
    def test_the_threshold_lets_through_no_more_than_the_target_share(self):
        scores = [index / 1000 for index in range(1000)]
        threshold = threshold_for(scores, 0.01)
        self.assertLessEqual(sum(score >= threshold for score in scores) / 1000, 0.01)
        self.assertGreater(sum(score >= threshold - 0.002 for score in scores) / 1000, 0.01)

    def test_too_few_impostor_scores_give_no_threshold(self):
        self.assertIsNone(threshold_for([0.1] * 50, 0.001))


if __name__ == "__main__":
    unittest.main()
