#!/usr/bin/env python3
"""
Write src/login/benefits/usagov.json from the files USA.gov's benefit finder reads in a browser.

    python3 scripts/make_benefits.py                 fetch the six files and write the copy
    python3 scripts/make_benefits.py --from DIR      the same from files saved earlier (death.json, es_death.json, ...)
    python3 scripts/make_benefits.py --check         fetch again and say what changed since the copy; write nothing
    python3 scripts/make_benefits.py --check --links also request every agency page in the copy

The words, the questions, the rules and the links are copied as they are. The only change is that markup is taken
out of a sentence (<p>, <strong>), and an answer is stored as its place in the question's list so that one set of
answers reads the same in English and Spanish. Exit status is 1 when the check finds a change or a page that fails.
"""
import hashlib
import html
import json
import os
import re
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date

BASE = "https://www.usa.gov/s3/files/benefit-finder/api/life-event/"
EVENTS = ["death", "disability", "retirement"]
LANGUAGES = {"en": "", "es": "es_"}
CODE = {"repository": "https://github.com/GSA/px-benefit-finder", "commit": "e1bb66032da03e5c1c1cfe2198ac809516fae1d2"}
AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "login", "benefits", "usagov.json")
DATE = re.compile(r"^(<=|>=|<|>|=)(?:(\d+)years|(\d\d)-(\d\d)-(\d{4}))")


def get(url, method="GET"):
    request = urllib.request.Request(url, method=method, headers={"User-Agent": AGENT, "Accept": "text/html,application/json;q=0.9,*/*;q=0.8", "Accept-Language": "en-US,en;q=0.9"})
    return urllib.request.urlopen(request, timeout=25)


def plain(text):
    text = re.sub(r"</p>\s*<p[^>]*>", "\n\n", text or "")
    text = html.unescape(re.sub(r"<[^>]+>", "", text)).replace("\xa0", " ")
    return re.sub(r"[ \t\r]+", " ", text).strip()


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def bare(key, prefix):
    return key[len(prefix):] if prefix and key.startswith(prefix) else key


def questions(fieldsets, prefix, notes, parent=None):
    out = []
    for item in fieldsets:
        field = item["fieldset"]
        inputs = field["inputs"]
        if len(inputs) != 1:
            sys.exit(f"{field['criteriaKey']} has {len(inputs)} inputs; this script reads one")
        entry = inputs[0]["inputCriteria"]
        kind = entry["type"]
        question = {"key": bare(field["criteriaKey"], prefix), "legend": plain(field["legend"])}
        if plain(field.get("hint")):
            question["hint"] = plain(field["hint"])
        if field.get("required"):
            question["required"] = True
        if kind == "Date":
            question["type"] = "date"
        elif kind in ("Radio", "Select"):
            question["type"] = "choice"
            question["options"] = [plain(value["option"]) for value in entry["values"]]
            question["values"] = [value["value"] for value in entry["values"]]
        else:
            sys.exit(f"{field['criteriaKey']} is a {kind}; this script reads Date, Radio and Select")
        if parent:
            question["when"] = parent
        out.append(question)
        gate = entry.get("childDependencyOption")
        for child in field.get("children") or []:
            if gate not in question.get("values", []):
                sys.exit(f"{field['criteriaKey']} shows a question on an answer it does not offer: {gate}")
            out += questions(child["fieldsets"], prefix, notes, {"key": question["key"], "is": question["values"].index(gate)})
    return out


def event(data, prefix, notes, name):
    form = data["lifeEventForm"]
    sections = [{"heading": plain(s["section"]["heading"]), "questions": questions(s["section"]["fieldsets"], prefix, notes)} for s in form["sectionsEligibilityCriteria"]]
    asked = {q["key"]: q for s in sections for q in s["questions"]}
    benefits, seen = [], set()
    for item in data["benefits"]:
        benefit = item["benefit"]
        rules = []
        for rule in benefit["eligibility"]:
            key = bare(rule["criteriaKey"], prefix)
            entry = {"key": key, "label": plain(rule["label"])}
            question = asked.get(key)
            if not question:
                notes.append(f"{name}: “{plain(benefit['title'])}” has a rule on {key}, which the form never asks")
                entry["unasked"] = True
            elif question["type"] == "date":
                for value in rule["acceptableValues"]:
                    if not DATE.match(value):
                        sys.exit(f"{name}: {benefit['title']}: date rule not understood: {value}")
                entry["dates"] = [DATE.match(value).group(0) for value in rule["acceptableValues"]]
            else:
                missing = [value for value in rule["acceptableValues"] if value not in question["values"]]
                if missing:
                    notes.append(f"{name}: “{plain(benefit['title'])}” accepts {missing} for {key}, which is not an answer the form offers")
                entry["accept"] = [question["values"].index(value) for value in rule["acceptableValues"] if value in question["values"]]
            rules.append(entry)
        link = benefit["SourceLink"].strip()
        if not re.match(r"^https://[a-z0-9.-]+\.(gov|mil)(/|$)", link):
            sys.exit(f"{name}: {benefit['title']}: not a government page: {link}")
        ident = slug(plain(benefit["title"]))
        if ident in seen:
            sys.exit(f"{name}: two benefits named {benefit['title']}")
        seen.add(ident)
        out = {"id": ident, "title": plain(benefit["title"]), "agency": plain(benefit["agency"]["title"]), "summary": plain(benefit["summary"]), "link": link, "rules": rules}
        if prefix and benefit.get("SourceIsEnglish"):
            out["english"] = True
        benefits.append(out)
    for section in sections:
        for question in section["questions"]:
            question.pop("values", None)
    return {"title": plain(form["title"]), "summary": plain(form["summary"]), "time": plain(form.get("timeEstimate")), "sections": sections, "benefits": benefits}, form.get("relevantBenefits") or []


def build(read):
    notes, files, languages = [], [], {}
    for language, prefix in LANGUAGES.items():
        events, names = {}, {}
        for name in EVENTS:
            raw = read(prefix + name + ".json")
            files.append({"url": BASE + prefix + name + ".json", "sha256": hashlib.sha256(raw).hexdigest(), "bytes": len(raw)})
            events[name], related = event(json.loads(raw)["data"], prefix, notes, prefix + name)
            for other in related:
                entry = other["lifeEvent"]
                names[bare(entry["lifeEventId"], prefix)] = {"name": plain(entry["searchTitle"]), "about": plain(entry["body"])}
        for name in EVENTS:
            if name not in names:
                sys.exit(f"{language}: no short name found for {name}")
            events[name] = {**names[name], **events[name]}
        languages[language] = events
    shape = lambda events: {name: [(q["key"], q["type"], len(q.get("options", [])), json.dumps(q.get("when"))) for s in e["sections"] for q in s["questions"]] for name, e in events.items()}
    if shape(languages["en"]) != shape(languages["es"]):
        sys.exit("English and Spanish do not ask the same questions with the same number of answers")
    for language, events in languages.items():
        options = {}
        for name, e in events.items():
            for s in e["sections"]:
                for q in s["questions"]:
                    if options.setdefault(q["key"], q.get("options")) != q.get("options"):
                        sys.exit(f"{language}: {q['key']} offers different answers in {name}")
    for name in EVENTS:
        en, es = languages["en"][name]["benefits"], languages["es"][name]["benefits"]
        if len(en) != len(es):
            notes.append(f"{name}: {len(en)} benefits in English, {len(es)} in Spanish")
    return {"languages": languages}, files, notes


def fetch(name):
    return get(BASE + name).read()


def local(folder):
    return lambda name: open(os.path.join(folder, name), "rb").read()


def differences(old, new):
    out = []
    for language in LANGUAGES:
        for name in EVENTS:
            a, b = old["languages"][language][name], new["languages"][language][name]
            where = f"{language} {name}"
            if json.dumps(a["sections"], sort_keys=True) != json.dumps(b["sections"], sort_keys=True):
                out.append(f"{where}: the questions changed")
            was, now = {x["id"]: x for x in a["benefits"]}, {x["id"]: x for x in b["benefits"]}
            out += [f"{where}: removed: {was[i]['title']}" for i in was if i not in now]
            out += [f"{where}: added: {now[i]['title']}" for i in now if i not in was]
            for ident in was:
                if ident in now and was[ident] != now[ident]:
                    parts = [part for part in ("agency", "summary", "link", "rules") if was[ident].get(part) != now[ident].get(part)]
                    out.append(f"{where}: changed ({', '.join(parts)}): {was[ident]['title']}")
    return out


def page(url):
    for method in ("HEAD", "GET"):
        try:
            with get(url, method) as response:
                moved = response.geturl() if response.geturl().rstrip("/") != url.rstrip("/") else None
                return url, response.status, moved
        except urllib.error.HTTPError as error:
            status = error.code
        except Exception as error:
            status = type(error).__name__
    return url, status, None


def links(copy):
    urls = sorted({b["link"] for events in copy["languages"].values() for e in events.values() for b in e["benefits"]})
    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(page, urls))
    shut = [(url, status) for url, status, _ in results if status in (401, 403, 429)]
    bad = [(url, status) for url, status, _ in results if status != 200 and status not in (401, 403, 429)]
    moved = [(url, to) for url, status, to in results if status == 200 and to]
    print(f"{len(urls)} agency pages: {len(urls) - len(bad) - len(shut)} answer, {len(moved)} of them at a new address; {len(shut)} refuse a script and need a browser; {len(bad)} fail")
    for url, to in moved:
        print(f"  moved  {url}\n      -> {to}")
    for url, status in shut:
        print(f"  refuses a script ({status})  {url}")
    for url, status in bad:
        print(f"  FAILS ({status})  {url}")
    return bad


def main():
    args = sys.argv[1:]
    read = local(args[args.index("--from") + 1]) if "--from" in args else fetch
    copy, files, notes = build(read)
    counts = ", ".join(f"{name} {len(copy['languages']['en'][name]['benefits'])}" for name in EVENTS)
    asked = len({q["key"] for e in copy["languages"]["en"].values() for s in e["sections"] for q in s["questions"]})
    if "--check" in args:
        kept = json.load(open(OUT))
        changed = differences(kept, copy)
        print(f"Copy of {kept['source']['retrieved']}; USA.gov today: {counts} benefits, {asked} questions")
        print("Nothing changed since the copy." if not changed else f"{len(changed)} changes since the copy:")
        for line in changed:
            print("  " + line)
        bad = links(kept) if "--links" in args else []
        sys.exit(1 if changed or bad else 0)
    copy = {"source": {"site": "https://www.usa.gov/benefit-finder", "retrieved": date.today().isoformat(), "files": files, "code": CODE, "notes": notes}, **copy}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as out:
        json.dump(copy, out, ensure_ascii=False, indent=1)
        out.write("\n")
    print(f"{counts} benefits, {asked} questions, English and Spanish, retrieved {copy['source']['retrieved']}")
    for note in notes:
        print("  note: " + note)


main()
