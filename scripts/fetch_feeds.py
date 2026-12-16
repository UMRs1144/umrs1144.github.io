"""Fetch the PubMed RSS feeds of the five teams and store them as small JSON files
read by the pages (assets/data/pubmed-equipe-N.json).

Usage:  python scripts/fetch_feeds.py
Runs automatically in GitHub Actions before each publication and once a day
(see .github/workflows/pages.yml). Standard library only.

Safety: if a feed cannot be fetched or returns no item, the previous JSON file is kept
unchanged (the committed snapshot), so a PubMed outage never empties the pages.
Titles, authors and journals are stored as plain text; the pages insert them as text,
never as HTML.
"""
import email.utils
import html
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from fetch_publications import display_title

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
TEAMS_DIR = os.path.join(ROOT, "content", "equipes")
OUT_DIR = os.path.join(ROOT, "assets", "data")
MAX_ITEMS = 15          # items kept per team (the feeds return 15)
MAX_AUTHORS = 6         # authors kept per item, then "et al."
NS = {"dc": "http://purl.org/dc/elements/1.1/"}


def text(s):
    """Plain text: strip tags and entities, collapse spaces."""
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", s or ""))).strip()


def parse(xml_bytes):
    root = ET.fromstring(xml_bytes)
    items = []
    for it in root.iter("item"):
        ids = [i.text or "" for i in it.findall("dc:identifier", NS)]
        pmid = next((i[5:] for i in ids if i.startswith("pmid:")), "")
        doi = next((i[4:] for i in ids if i.startswith("doi:")), "")
        authors = [text(a.text) for a in it.findall("dc:creator", NS)]
        date = (it.findtext("dc:date", default="", namespaces=NS) or "").strip()
        if not date and it.findtext("pubDate"):
            date = email.utils.parsedate_to_datetime(it.findtext("pubDate")).date().isoformat()
        if not pmid:
            continue
        items.append({
            "pmid": pmid,
            "titre": display_title(text(it.findtext("title")), pmid, doi),
            "revue": text(it.findtext("dc:source", default="", namespaces=NS)),
            "date": date,
            "auteurs": authors[:MAX_AUTHORS],
            "et_al": len(authors) > MAX_AUTHORS,
            "doi": doi,
            "lien": "https://pubmed.ncbi.nlm.nih.gov/%s/" % pmid,
        })
    return items[:MAX_ITEMS]


def main():
    from fetch_publications import profile_only_dois
    excluded = profile_only_dois()
    teams = []
    for name in sorted(os.listdir(TEAMS_DIR)):
        if name.endswith(".json"):
            with open(os.path.join(TEAMS_DIR, name), encoding="utf-8") as fh:
                teams.append(json.load(fh))
    os.makedirs(OUT_DIR, exist_ok=True)
    status = 0
    for t in teams:
        out = os.path.join(OUT_DIR, "pubmed-equipe-%d.json" % t["num"])
        if not t.get("flux"):
            continue
        try:
            req = urllib.request.Request(t["flux"], headers={"User-Agent": "umrs1144-site-feeds/1.0"})
            with urllib.request.urlopen(req, timeout=60) as r:
                items = [a for a in parse(r.read()) if a["doi"].casefold() not in excluded]
            if not items:
                raise ValueError("feed returned no item")
        except Exception as e:  # keep the previous snapshot
            print("team %d: NOT updated (%s); previous file kept" % (t["num"], e))
            status = 1
            continue
        data = {"equipe": t["num"], "flux": t["flux"],
                "mis_a_jour": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "articles": items}
        with open(out, "w", encoding="utf-8", newline="\n") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
        print("team %d: %d articles, latest %s" % (t["num"], len(items), items[0]["date"]))
    # never fail the publication because of a feed: exit 0, the log tells what happened
    if status:
        print("Some feeds were not updated; the site keeps the previous versions.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
