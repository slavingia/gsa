"""Fails if the site would not publish or a page of it points at something that is not there.

    python3 .github/check_site.py

A committed link to a folder that is not in the repository stops GitHub Pages from publishing at all. Only addresses
inside the site are followed: a page on someone else's site can be down without anything here being wrong.
"""
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, unquote, urljoin, urlsplit

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://slavingia.github.io/gsa/"
PAGES = ["index.html", "404.html", "sedi/index.html", "states/index.html", "announce/index.html", "announce/ask/index.html", "announce/with/index.html"]


class Page(HTMLParser):
    def __init__(self, text: str):
        super().__init__()
        self.ids: set[str] = set()
        self.links: list[str] = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        found = dict(attrs)
        if found.get("id"):
            self.ids.add(found["id"])
        self.links += [found[name] for name in ("href", "src", "poster") if found.get(name)]
        self.links += [part.split()[0] for part in (found.get("srcset") or "").split(",") if part.strip()]
        if tag == "meta" and (found.get("content") or "").startswith(SITE):
            self.links.append(found["content"])


def main() -> None:
    wrong = []
    for line in subprocess.check_output(["git", "ls-files", "-s"], cwd=ROOT, text=True).splitlines():
        mode, name = line.split()[0], line.split("\t", 1)[1]
        if mode == "120000":
            target = (ROOT / name).resolve()
            if not target.is_relative_to(ROOT) or not target.exists():
                wrong.append(f"{name} is a link to something outside the repository, which stops the site from publishing")
    starts = {start["id"] for start in json.loads((ROOT / "prototype/starts.json").read_text())["starts"]}
    pages = {name: Page((ROOT / name).read_text()) for name in PAGES}
    for name, page in pages.items():
        for link in page.links:
            address = urlsplit(urljoin(SITE + name, link))
            if not address.geturl().startswith(SITE):
                continue
            path = unquote(address.path.removeprefix("/gsa/"))
            file = path + "index.html" if not path or path.endswith("/") else path
            if not (ROOT / file).is_file() and not (ROOT / file / "index.html").is_file():
                wrong.append(f"{name}: {link} is not there")
            elif file in pages and address.fragment and address.fragment not in pages[file].ids:
                wrong.append(f"{name}: {link} names a part of the page that is not there")
            elif file == "prototype/index.html":
                wrong += [f"{name}: {link} is not a start" for start in parse_qs(address.query).get("start", []) if start not in starts]
    if wrong:
        sys.exit("\n".join(wrong))
    print(f"{len(PAGES)} pages, {sum(len(page.links) for page in pages.values())} links: nothing missing")


if __name__ == "__main__":
    main()
