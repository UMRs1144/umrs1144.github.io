"""Refresh public ORCID bibliographies for the directory. Run from an IDE or GitHub Actions."""
import html
import json
import re
import sys
import time
from datetime import date
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "assets/data/orcid.json"
# Public work details missing from the summary endpoint, keyed by ORCID and work put-code.
DETAILS = json.loads((ROOT / "content/publications-orcid.json").read_text())
# Bibliographic records only. Software, datasets, patents and activities are distinct outputs.
PUBLICATIONS = set("""book book-chapter book-review edited-book journal-article journal-issue
magazine-article manual newsletter-article newspaper-article preprint report review
supervised-student-publication technical-standard thesis dissertation
dissertation-thesis working-paper conference-paper conference-abstract conference-proceedings
encyclopedia-entry dictionary-entry translation annotation scholarly-edition letter
report-chapter""".split())


def value(field):
    """Extract an ORCID value, removing inline scientific markup but retaining its text."""
    return html.unescape(re.sub(r"<[^>]+>", "", (field or {}).get("value", ""))).strip()


def bibliography(record, identifier):
    """Keep the preferred public summary in each ORCID group and merge repeated DOIs."""
    works = []
    seen = set()
    for group in record["group"]:
        summaries = sorted(group["work-summary"], key=lambda s: int(s.get("display-index") or 0), reverse=True)
        summary = next((s for s in summaries if s["type"] in PUBLICATIONS and s["visibility"] == "public"), None)
        if not summary:
            continue
        title = value(summary["title"]["title"])
        if not title:
            continue
        ids = group["external-ids"]["external-id"]
        doi = next((i["external-id-value"].strip() for i in ids if i["external-id-type"] == "doi"
                    and i["external-id-relationship"] == "self"), "")
        doi = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", doi, flags=re.I)
        details = DETAILS.get(identifier, {}).get(str(summary["put-code"]), {})
        doi = details.get("doi", doi)
        url = value(summary.get("url"))
        if doi.startswith("10."):
            url = "https://doi.org/" + quote(doi, safe="/():;")
        elif urlsplit(url).scheme.lower() not in ("http", "https") or not urlsplit(url).netloc:
            url = f"https://orcid.org/{identifier}/work/{summary['put-code']}"
        pubdate = summary.get("publication-date") or {}
        published = "-".join(value(pubdate[k]).zfill(2) for k in ("year", "month", "day") if pubdate.get(k))
        key = doi.casefold() if doi else (title.casefold(), published[:4])
        if key in seen:
            continue
        seen.add(key)
        work = dict(title=title, date=published, journal=value(summary.get("journal-title")), url=url)
        for item in ids:
            if item["external-id-type"] == "pmid" and item["external-id-relationship"] == "self":
                pmid = item["external-id-value"].strip()
                if pmid.isdigit():
                    work["pmid"] = pmid
        if details:
            work.update({k: v for k, v in details.items() if k != "doi"})
            if not doi:
                work["url"] = f"https://orcid.org/{identifier}"
        works.append(work)
    return sorted(works, key=lambda w: w["date"], reverse=True)


def fetch(identifier):
    """Retry transient errors and respect ORCID's retry delay."""
    request = Request(f"https://pub.orcid.org/v3.0/{identifier}/works",
                      headers={"Accept": "application/json", "User-Agent": "UMRS1144-directory/1.0"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=40) as response:
                return bibliography(json.load(response), identifier)
        except (URLError, TimeoutError) as error:
            if attempt == 2 or isinstance(error, HTTPError) and error.code < 500 and error.code != 429:
                raise
            delay = error.headers.get("Retry-After", "") if isinstance(error, HTTPError) else ""
            time.sleep(int(delay) if delay.isdigit() else 2 ** (attempt + 1))


def main():
    """Update each record independently and replace the cache atomically."""
    members = [json.loads(p.read_text("utf8")) for p in (ROOT / "content/membres").glob("*.json")]
    identifiers = sorted({m["orcid"] for m in members if m.get("orcid")})
    previous = json.loads(CACHE.read_text("utf8")) if CACHE.exists() else {}
    records = {}
    failed = []
    for identifier in identifiers:
        try:
            works = fetch(identifier)
            records[identifier] = {"checked": date.today().isoformat(), "works": works}
            print(identifier, len(works), flush=True)
        except (URLError, TimeoutError, ValueError, KeyError) as error:
            print(identifier, error, file=sys.stderr, flush=True)
            failed.append(identifier)
            if identifier in previous:
                records[identifier] = previous[identifier]
        time.sleep(.25)
    temp = CACHE.with_suffix(".tmp")
    temp.write_text(json.dumps(records, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
    temp.replace(CACHE)
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())
