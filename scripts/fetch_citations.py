"""Refresh compact, public citation metadata. Never store abstracts, contact or affiliation text."""
import hashlib
import html
import json
import os
import re
import time
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import unquote, urlencode
from urllib.request import Request, urlopen

from fetch_publications import UNIT_RE, kind, orcid_norm, fold

DATA = Path(__file__).resolve().parents[1] / "assets/data"
CACHE = DATA / "citations.json"


def clean(text):
    text = html.unescape(re.sub(r"<[^>]*>", "", text or ""))
    text = re.sub(r"(?i)\.?\s*electronic address:.*", "", text)
    return re.sub(r"[\w.+-]+@[\w.-]+\.\w+", "", text).strip()


def identifiers(work):
    url = work.get("url", "")
    doi = work.get("doi") or (unquote(url.split("doi.org/", 1)[1]) if "doi.org/" in url else "")
    match = re.search(r"(?:europepmc.org/abstract/med|pubmed.ncbi.nlm.nih.gov)/(\d+)", url, re.I)
    pmid = work.get("pmid") or (match[1] if match else "")
    return html.unescape(doi).strip().lower(), str(pmid)


def title_key(title, date):
    text = re.sub(r"[^a-z0-9]", "", fold(title))
    return (text, date[:4]) if len(text) >= 40 and date else None


def author(first, last, name, orcid):
    # Family and given names remain separate so a new member can be recognised on a later build.
    values = [clean(first), clean(last)] if last else [clean(name)]
    if orcid and last:
        values.append(orcid_norm(orcid))
    return values


def europe_pmc(record):
    info = record.get("journalInfo", {})
    journal = info.get("journal", {})
    year = str(info.get("yearOfPublication") or record.get("pubYear") or "")
    month = info.get("monthOfPublication")
    authors = record.get("authorList", {}).get("author", [])
    types = set(record.get("pubTypeList", {}).get("pubType", []))
    row = dict(doi=record.get("doi", "").lower(), pmid=record["pmid"],
               pmcid=record.get("pmcid"), open_access=record.get("isOpenAccess") == "Y",
               titre=clean(record.get("title")).rstrip("."), revue=journal.get("title"),
               revue_abr=journal.get("isoabbreviation"), volume=info.get("volume"),
               numero=info.get("issue"), pages=record.get("pageInfo"),
               date=year + ("-%02d" % int(month) if month else ""),
               type=kind(types), retire="Retracted Publication" in types,
               unite=any(UNIT_RE.search(aff.get("affiliation", "")) for a in authors
                         for aff in a.get("authorAffiliationDetailsList", {}).get("authorAffiliation", [])),
               authors=[author(a.get("firstName") or a.get("initials"), a.get("lastName"),
                               a.get("fullName") or a.get("collectiveName"),
                               (a.get("authorId") or {}).get("value")) for a in authors])
    return {k: v for k, v in row.items() if v}


def crossref(record):
    parts = (record.get("published-print") or record.get("published-online") or {}).get("date-parts", [[]])[0]
    row = dict(doi=record["DOI"].lower(), volume=record.get("volume"), numero=record.get("issue"),
               pages=record.get("page"), numero_article=record.get("article-number"),
               revue=clean((record.get("container-title") or [""])[0]),
               date="-".join(str(p).zfill(2) for p in parts),
               authors=[author(a.get("given"), a.get("family"), a.get("name"), a.get("ORCID"))
                        for a in record.get("author", [])])
    return {k: v for k, v in row.items() if v}


def get(url, **params):
    req = Request(url + "?" + urlencode(params), headers={"User-Agent": "UMRS1144-directory/1.0"})
    with urlopen(req, timeout=25) as response:
        return json.load(response)


def lookup(keys):
    query = "SRC:MED AND (" + " OR ".join('DOI:"%s"' % k if k.startswith("10.") else "EXT_ID:" + k
                                         for k in keys) + ")"
    result = get("https://www.ebi.ac.uk/europepmc/webservices/rest/search",
                 query=query, resultType="core", format="json", pageSize=100)
    rows = [europe_pmc(r) for r in result["resultList"]["result"]]
    missing = {k for k in keys if k.startswith("10.")} - {r.get("doi") for r in rows}
    if missing:
        result = get("https://api.crossref.org/works", filter=",".join("doi:" + k for k in sorted(missing)),
                     rows=50, select="DOI,volume,issue,page,article-number,author,published-print,published-online,container-title")
        rows.extend(crossref(r) for r in result["message"]["items"])
    return {key: r for r in rows for key in identifiers(r) if key in keys}


def match_titles(works):
    """For older works without IDs, require one exact long title and the same year."""
    query = "SRC:MED AND (" + " OR ".join('TITLE:"%s"' % re.sub(r"[^\w ]", " ", w["title"])
                                         for w in works.values()) + ")"
    result = get("https://www.ebi.ac.uk/europepmc/webservices/rest/search",
                 query=query, resultType="core", format="json", pageSize=50)
    if result["hitCount"] > 50:
        return {}
    rows = [europe_pmc(r) for r in result["resultList"]["result"]]
    matches = {}
    for key, w in works.items():
        wanted = title_key(w["title"], w["date"])
        found = [r for r in rows if title_key(r.get("titre", ""), r.get("date", "")) == wanted]
        if len(found) == 1:
            matches[key] = found[0]
    return matches


def refresh_counts(cache, today):
    """Crossref citation counts are snapshots. A missing count never means zero."""
    import collections
    grouped = collections.defaultdict(list)
    for row in cache.values():
        if row.get("doi") and row.get("citations", {}).get("date", "") < (today - timedelta(days=30)).isoformat():
            grouped[row["doi"]].append(row)
    keys = sorted(grouped, key=lambda k: (grouped[k][0].get("citations", {}).get("date", ""), k))
    for start in range(0, min(len(keys), 160), 40):
        batch = keys[start:start + 40]
        try:
            result = get("https://api.crossref.org/works", filter=",".join("doi:" + k for k in batch),
                         rows=50, select="DOI,is-referenced-by-count")
            for item in result["message"]["items"]:
                doi = item["DOI"].lower()
                count = item.get("is-referenced-by-count")
                if doi in batch and isinstance(count, int) and count >= 0:
                    for row in grouped[doi]:
                        row["citations"] = dict(nombre=count, date=today.isoformat(), source="Crossref")
        except (OSError, ValueError, KeyError) as error:
            print("Crossref unavailable, retaining previous counts:", error)
            break
        time.sleep(1)


def main():
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    previous = Path(os.environ.get("RUNNER_TEMP", DATA)) / "citations.previous"
    if previous.exists():
        for key, row in json.loads(previous.read_text()).items():
            current = cache.get(key, {})
            newest = max([current, row], key=lambda r: r.get("checked", ""))
            counts = [v["citations"] for v in (row, current) if "citations" in v and v.get("doi") == newest.get("doi")]
            if counts:
                newest["citations"] = max(counts, key=lambda r: r["date"])
            cache[key] = newest
        previous.unlink()
    records = json.loads((DATA / "orcid.json").read_text())
    works = [w for record in records.values() for w in record["works"]]
    works.extend(json.loads((DATA / "pubmed.json").read_text())["articles"])
    aliases = {key: k for k, row in cache.items() for key in identifiers(row) if key and not k.startswith("title:")}
    keys = {aliases.get(doi or pmid, doi or pmid) for doi, pmid in map(identifiers, works)}
    today = date.today()
    def due(key):
        row = cache.get(key, {})
        days = 30 if row.get("authors") else 7
        return row.get("checked", "") < (today - timedelta(days=days)).isoformat()
    # New records first. Bound retries during deployments even if a service is slow.
    todo = sorted((k for k in keys if re.fullmatch(r'10\.\d{4,9}/[^"\s]+|\d+', k) and due(k)),
                  key=lambda k: (cache.get(k, {}).get("checked", ""), k))
    titles = {}
    known = {title_key(row.get("titre", ""), row.get("date", "")) for row in cache.values()}
    for w in works:
        if any(identifiers(w)) or not w.get("title"):
            continue
        key = title_key(w["title"], w["date"])
        if key and key not in known:
            titles["title:" + hashlib.sha256(" ".join(key).encode()).hexdigest()] = w
    pending = sorted((k for k in titles if due(k)), key=lambda k: (cache.get(k, {}).get("checked", ""), k))
    batches = [todo[i:i+20] for i in range(0, min(len(todo), 120), 20)]
    if os.environ.get("GITHUB_EVENT_NAME") != "push":
        batches.extend(pending[i:i+8] for i in range(0, min(len(pending), 48), 8))
    for batch in batches:
        try:
            rows = match_titles({k: titles[k] for k in batch}) if batch[0] in titles else lookup(batch)
        except (OSError, ValueError, KeyError) as error:
            print("Citation service unavailable, retaining previous records:", error)
            break
        for key in batch:
            cache[key] = {**cache.get(key, {}), **rows.get(key, {}), "checked": today.isoformat()}
        time.sleep(1)
    refresh_counts(cache, today)
    temp = CACHE.with_suffix(".tmp")
    temp.write_text(json.dumps(cache, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n")
    temp.replace(CACHE)


if __name__ == "__main__":
    main()
