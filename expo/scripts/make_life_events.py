#!/usr/bin/env python3
"""
Write src/benefits/bears.json from GSA-TTS/usagov-benefits-eligibility, the code behind USA.gov's benefit finder
(the 10x project BEARS). It is a work of the U.S. government, dedicated to the public domain (CC0).

    git clone --depth 1 https://github.com/GSA-TTS/usagov-benefits-eligibility
    python3 scripts/make_life_events.py path/to/usagov-benefits-eligibility

Needs PyYAML. The words, the eligibility rules and the links are copied as they are. Nothing is added to them.
One answer is spelled two ways there ("a member of the National Guard Reserves" in the list of answers, "...Guard or
Reserves" in two benefits' rules), so on the site that answer can never meet those two rules. SAME makes them one.
"""
import csv
import glob
import json
import os
import subprocess
import sys

import yaml

repo = sys.argv[1]
EVENTS = ["death-of-a-loved-one", "disability", "retirement"]
SAME = {"a member of the National Guard Reserves": "a member of the National Guard or Reserves"}


def words(path):
    return json.load(open(os.path.join(repo, "locales", "en", path)))


def front(path):
    text = open(path).read()
    return yaml.safe_load(text.split("---")[1])


def said(table, key):
    """A value in the content is either a key into the locale file or the value itself (true, a date rule)."""
    return table.get(key, key) if isinstance(key, str) else key


labels = words("criteria.json")
criteria = {}
for row in csv.DictReader(open(os.path.join(repo, "content", "criteria.csv"))):
    key, kind = row["criteriaKey"], row["type"]
    if not kind:
        continue
    values = [SAME.get(labels[v], labels[v]) for v in row["values"].split(";") if v in labels]
    criteria[key] = {"label": labels[row["criteria.criteriaKey.label"]].strip(), "type": kind, **({"values": values} if values else {})}

events = {}
for event in EVENTS:
    meta = front(os.path.join(repo, "content", "life-events", event + ".md"))
    table = words(f"life-events/{event}.json")
    events[event] = {
        "title": table[meta["title"]],
        "summary": table[meta["summary"]],
        "first": [f["criteriaKey"] for f in meta["topLevelFilter"]],
        "groups": [{"label": table[g["label"]], "keys": g["criteriaKeys"]} for g in meta["eligibilityCriteria"]],
    }

benefits = []
for path in sorted(glob.glob(os.path.join(repo, "content", "benefits", "*.md"))):
    meta = front(path)
    name = os.path.basename(path)[:-3]
    for_events = [e for e in meta.get("lifeEvents", []) if e in EVENTS]
    if not for_events:
        continue
    table = words(f"benefits/{name}.json")
    rules = []
    for rule in meta.get("eligibility") or []:
        if rule["criteriaKey"] not in criteria:
            sys.exit(f"{name} names a criterion that is not in criteria.csv: {rule['criteriaKey']}")
        accept = [SAME.get(v, v) if isinstance(v, str) else v for v in (said(table, v) for v in rule.get("acceptableValues") or [])]
        label = table.get(rule["label"], "").strip() if rule.get("label") else ""
        rules.append({"key": rule["criteriaKey"], "accept": accept, **({"label": label} if label else {})})
    benefits.append({
        "id": name,
        "title": table[meta["title"]].strip(),
        "agency": table[meta["source"]["name"]].strip(),
        "link": table[meta["source"]["link"]].strip(),
        "summary": table[meta["summary"]].strip(),
        "events": for_events,
        "rules": rules,
    })

commit = subprocess.run(["git", "-C", repo, "rev-parse", "HEAD"], capture_output=True, text=True).stdout.strip()
used = {r["key"] for b in benefits for r in b["rules"]} | {k for e in events.values() for k in e["first"]} | {k for e in events.values() for g in e["groups"] for k in g["keys"]}
out = {
    "source": {"repository": "https://github.com/GSA-TTS/usagov-benefits-eligibility", "commit": commit, "license": "CC0-1.0"},
    "criteria": {k: v for k, v in criteria.items() if k in used},
    "events": events,
    "benefits": benefits,
}
here = os.path.dirname(os.path.abspath(__file__))
path = os.path.join(here, "..", "src", "benefits", "bears.json")
json.dump(out, open(path, "w"), ensure_ascii=False, indent=1)
print(f"{len(benefits)} benefits, {len(out['criteria'])} criteria, {len(events)} life events, from {commit[:10]}")
