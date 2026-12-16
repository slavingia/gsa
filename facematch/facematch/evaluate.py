import argparse
import csv
import itertools
import json
import os
import sys

from . import config as settings
from . import models
from .images import ImageError, decode

KINDS = (".jpg", ".jpeg", ".jp2", ".j2k", ".jpf")
TARGETS = (0.01, 0.001, 0.0001)


def gather(root):
    people = {}
    for name in sorted(os.listdir(root)):
        folder = os.path.join(root, name)
        if not os.path.isdir(folder):
            continue
        files = sorted(entry for entry in os.listdir(folder) if entry.lower().endswith(KINDS))
        references = [entry for entry in files if entry.lower().startswith("reference")]
        probes = [entry for entry in files if entry.lower().startswith("probe")]
        if len(references) == 1 and probes:
            people[name] = (os.path.join(folder, references[0]), [os.path.join(folder, entry) for entry in probes])
    return people


def groups(root):
    path = os.path.join(root, "groups.csv")
    if not os.path.exists(path):
        return {}
    with open(path, newline="") as handle:
        return {row["identity"]: row["group"] for row in csv.DictReader(handle)}


def face(path, config, model):
    with open(path, "rb") as handle:
        data = handle.read()
    try:
        return model.find(decode(data, config.limits))
    except ImageError:
        return None


def rate(part, whole):
    return None if whole == 0 else part / whole


def threshold_for(impostors, target):
    ranked = sorted(impostors, reverse=True)
    if len(ranked) * target < 1:
        return None
    allowed = int(target * len(ranked))
    if allowed >= len(ranked):
        return ranked[-1]
    return ranked[allowed] + 1e-9


def summarise(genuine, impostor, misses, threshold):
    attempts = len(genuine) + misses
    return {
        "genuine_comparisons": attempts,
        "impostor_comparisons": len(impostor),
        "no_face_in_genuine_pairs": misses,
        "false_non_match_rate": rate(sum(score < threshold for score in genuine) + misses, attempts),
        "false_match_rate": rate(sum(score >= threshold for score in impostor), len(impostor)),
    }


def run(root, threshold, config, model):
    people = gather(root)
    labels = groups(root)
    references = {name: face(paths[0], config, model) for name, paths in people.items()}
    probes = {name: [face(path, config, model) for path in paths[1]] for name, paths in people.items()}
    genuine = {name: [] for name in people}
    misses = {name: 0 for name in people}
    for name in people:
        for probe in probes[name]:
            if references[name] is None or probe is None:
                misses[name] += 1
            else:
                genuine[name].append(model.score(references[name], probe))
    impostor = []
    for first, second in itertools.permutations(people, 2):
        if references[first] is None:
            continue
        for probe in probes[second]:
            if probe is not None:
                impostor.append((first, second, model.score(references[first], probe)))
    every_genuine = [score for scores in genuine.values() for score in scores]
    every_impostor = [score for _, _, score in impostor]
    report = {
        "model": model.name,
        "model_version": model.version,
        "identities": len(people),
        "smallest_false_match_rate_this_set_can_show": rate(1, len(every_impostor)),
        "thresholds_at_false_match_rate": {
            str(target): threshold_for(every_impostor, target) for target in TARGETS
        },
    }
    if threshold is not None:
        report["threshold"] = threshold
        report["overall"] = summarise(every_genuine, every_impostor, sum(misses.values()), threshold)
        by_group = {}
        for label in sorted(set(labels.values())):
            members = {name for name in people if labels.get(name) == label}
            by_group[label] = summarise(
                [score for name in members for score in genuine[name]],
                [score for first, second, score in impostor if first in members and second in members],
                sum(misses[name] for name in members),
                threshold,
            )
        if by_group:
            report["groups"] = by_group
    return report


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python -m facematch.evaluate")
    parser.add_argument("root")
    parser.add_argument("--threshold", type=float)
    args = parser.parse_args(argv)
    try:
        config = settings.load(service=False)
        model = models.load(config)
    except settings.ConfigError as error:
        print(f"facematch: {error}", file=sys.stderr)
        return 2
    json.dump(run(args.root, args.threshold, config, model), sys.stdout, indent=2)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
