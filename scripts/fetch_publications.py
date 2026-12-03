"""Build the complete publication list of the five teams (assets/data/publications.json),
read by the explorer of publications.html.

Usage:  python scripts/fetch_publications.py
Runs in GitHub Actions before each publication and once a day (.github/workflows/pages.yml).
Standard library only.

Method (same definition as the team PubMed RSS feeds, but without their 15 / 100 item cap):
  1. for each team, a PubMed search on the ORCID identifiers of its current members
     (content/membres/*.json, fields "equipe" and "orcid"): "<orcid>[auid] OR ...";
     checked on 2026-12-03: every item of the five team feeds is in these searches;
  2. every record found is downloaded once (E-utilities efetch, XML) and reduced to what the page shows:
     title, journal, date, authors, DOI, publication type, unit members among the authors,
     and whether an author affiliation mentions the unit (UMR-S 1144).

Unit members among the authors: by ORCID when PubMed has one on the author, otherwise by name (same family name
and same first name as in the unit directory; a family name of 3 letters or less needs the full first name).
This only links names to member pages and feeds the "member" filter: the teams of a paper come from step 1 alone.

Known limits, stated on the page: a paper is listed only if a member's ORCID is attached to it in PubMed,
and a member's papers from before joining the unit are included (the affiliation switch removes them).

Safety: if PubMed cannot be reached, returns an error, or the new list is less than half the previous one,
the previous file is kept unchanged, so an outage never empties the page. Text is stored as plain text;
the page inserts it as text, never as HTML.
"""
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

# ---------------------------------------------------------------------------
# PARAMETERS
# ---------------------------------------------------------------------------
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
MEMBERS_DIR = os.path.join(ROOT, "content", "membres")
OUT = os.path.join(ROOT, "assets", "data", "publications.json")
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
TOOL = "umrs1144-site"            # NCBI asks automated clients to name themselves (no e-mail sent)
PAUSE = 0.4                       # seconds between requests (NCBI: at most 3 per second without a key)
BATCH = 200                       # records per efetch request
MAX_AUTHORS = 10                  # authors stored per paper (plus the last one); members are always kept
MIN_KEEP_RATIO = 0.5              # refuse a new list shorter than half the previous one
TEAMS = ["1", "2", "3", "4", "5"]

# An affiliation that names the unit: "UMR-S 1144", "UMRS1144", "U1144", "Inserm 1144", "Unité 1144"...
UNIT_RE = re.compile(r"(?:\bU|UMR|UMRS|UMR[\s_-]*S|Unit|Unité|Unite|Inserm|INSERM)[\s_\-]*(?:S[\s_\-]*)?1144(?!\d)", re.I)

# PubMed publication types -> three groups shown by the page filter
REVIEW_TYPES = {"Review", "Systematic Review", "Meta-Analysis", "Scoping Review"}
OTHER_TYPES = {"Editorial", "Letter", "Comment", "Published Erratum", "News", "Preprint", "Retraction of Publication",
               "Expression of Concern", "Congress", "Interview", "Biography", "Portrait"}
MONTHS = {m: i + 1 for i, m in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split())}


# ---------------------------------------------------------------------------
# HELPERS
# ---------------------------------------------------------------------------
def text(node):
    """Plain text of an XML node (inline markup such as <i> kept as text), spaces collapsed."""
    if node is None:
        return ""
    return re.sub(r"\s+", " ", html.unescape("".join(node.itertext()))).strip()


def orcid_norm(value):
    """'https://orcid.org/0000-0002-1825-0097' or '0000000218250097' -> '0000-0002-1825-0097' ('' if not an ORCID)."""
    digits = re.sub(r"[^0-9Xx]", "", (value or "").rsplit("/", 1)[-1]).upper()
    return "-".join(digits[i:i + 4] for i in range(0, 16, 4)) if len(digits) == 16 else ""


def request(endpoint, params, post=False):
    """One E-utilities call, with a pause before it. Raises on HTTP or network errors."""
    params = dict(params, tool=TOOL)
    data = urllib.parse.urlencode(params).encode()
    url = EUTILS + endpoint + ("" if post else "?" + data.decode())
    time.sleep(PAUSE)
    req = urllib.request.Request(url, data=data if post else None, headers={"User-Agent": TOOL + "/1.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def iso_date(year, month, day):
    """Year, month (number or English abbreviation) and day -> 'YYYY-MM-DD' (missing parts -> 01)."""
    if not (year or "").isdigit():
        return ""
    m = (month or "1").strip()
    m = int(m) if m.isdigit() else MONTHS.get(m[:3].lower(), 1)
    d = int(day) if (day or "").isdigit() else 1
    return "%s-%02d-%02d" % (year, m, d)


def article_date(art):
    """First date the paper was public: the earliest of the electronic publication date, the PubMed entry dates
    and the journal issue date (the RSS feeds of the teams give the same date for almost every paper).
    An issue date without a day counts as the first of its month; a year-only issue date is used only alone."""
    dates = []
    a = art.find("MedlineCitation/Article/ArticleDate")
    if a is not None and a.findtext("Year"):
        dates.append(iso_date(a.findtext("Year"), a.findtext("Month"), a.findtext("Day")))
    for h in art.findall("PubmedData/History/PubMedPubDate"):
        if h.get("PubStatus") in ("entrez", "pubmed"):
            dates.append(iso_date(h.findtext("Year"), h.findtext("Month"), h.findtext("Day")))
    p = art.find("MedlineCitation/Article/Journal/JournalIssue/PubDate")
    issue = ""
    if p is not None:
        if p.findtext("Year"):
            issue = iso_date(p.findtext("Year"), p.findtext("Month"), p.findtext("Day")) if p.findtext("Month") else ""
        else:
            m = re.match(r"(\d{4})\s*([A-Za-z]{3})?", p.findtext("MedlineDate") or "")
            issue = iso_date(m.group(1), m.group(2), None) if m and m.group(2) else ""
    dates = [d for d in dates + [issue] if d]
    if dates:
        return min(dates)
    year = (p.findtext("Year") if p is not None else "") or ""
    return iso_date(year, "1", "1")


def kind(types):
    """Group of a paper from its PubMed publication types: 'article', 'synthese' or 'autre'."""
    if types & REVIEW_TYPES:
        return "synthese"
    if types & OTHER_TYPES and "Journal Article" not in types - OTHER_TYPES:
        return "autre"
    return "article"


# ---------------------------------------------------------------------------
# STEPS
# ---------------------------------------------------------------------------
def fold(s):
    """'Déclèves-Martin ' -> 'decleves martin' (ASCII, lower case, hyphens as spaces)."""
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[\s\-'.]+", " ", s).strip()


def load_members():
    """Every member of a team: ({orcid: member}, {family name token: [member, ...]})."""
    by_orcid, by_name = {}, {}
    for name in sorted(os.listdir(MEMBERS_DIR)):
        if not name.endswith(".json"):
            continue
        with open(os.path.join(MEMBERS_DIR, name), encoding="utf-8") as fh:
            m = json.load(fh)
        if m.get("equipe") not in TEAMS:
            continue
        member = {"id": name[:-5], "nom_dir": m.get("nom", "").strip(), "prenom_dir": m.get("prenom", "").strip(),
                  "equipe": m["equipe"], "prenom": fold(m.get("prenom")).split(" ")[0], "famille": fold(m.get("nom")).split(" ")}
        orcid = orcid_norm(m.get("orcid"))
        if orcid:
            by_orcid[orcid] = member
        for token in set(member["famille"]):
            if len(token) > 1:
                by_name.setdefault(token, []).append(member)
    return by_orcid, by_name


def by_name_match(fore, last, by_name):
    """The member an author is, by name, or None. Family name: the author's last name is the member's family name
    or one part of it (Labat in Labat-Deveaux). First name: the same first word, or the same initial when PubMed
    gives initials only and the family name is longer than 3 letters."""
    last_f, fore_f = fold(last), fold(fore)
    if not last_f or not fore_f:
        return None
    found = []
    for m in by_name.get(last_f.split(" ")[-1], []):
        if last_f not in (" ".join(m["famille"]),) and last_f not in m["famille"]:
            continue
        first = fore_f.split(" ")[0]
        initials_only = len(first) == 1
        if first == m["prenom"] or (initials_only and len(last_f) > 3 and first == m["prenom"][:1]):
            found.append(m)
    return found[0] if len(found) == 1 else None           # two members with the same name: no guess


def search(term):
    """All PMIDs of a PubMed search."""
    data = json.loads(request("esearch.fcgi", {"db": "pubmed", "retmode": "json", "retmax": 10000, "term": term}))
    result = data["esearchresult"]
    if "ERROR" in result:
        raise RuntimeError(result["ERROR"])
    ids = result["idlist"]
    if int(result["count"]) != len(ids):
        raise RuntimeError("search truncated: %s of %s" % (len(ids), result["count"]))
    return ids


def parse(article, members, by_name):
    """One <PubmedArticle> -> the dict stored in publications.json."""
    cit = article.find("MedlineCitation")
    art = cit.find("Article")
    authors, member_ids, unit = [], [], False
    for a in art.findall("AuthorList/Author"):
        name = text(a.find("CollectiveName")) or " ".join(filter(None, [a.findtext("ForeName"), a.findtext("LastName")]))
        orcid = next((orcid_norm(i.text) for i in a.findall("Identifier") if i.get("Source") == "ORCID"), "")
        member = members.get(orcid) if orcid else by_name_match(a.findtext("ForeName"), a.findtext("LastName"), by_name)
        if member and member["id"] not in member_ids:
            member_ids.append(member["id"])
        unit = unit or any(UNIT_RE.search(text(f)) for f in a.findall("AffiliationInfo/Affiliation"))
        authors.append({"nom": name, "membre": member["id"] if member else ""})
    kept = [(i, a) for i, a in enumerate(authors) if i < MAX_AUTHORS or i == len(authors) - 1 or a["membre"]]
    ids = {i.get("IdType"): (i.text or "").strip() for i in article.findall("PubmedData/ArticleIdList/ArticleId")}
    types = {text(t) for t in art.findall("PublicationTypeList/PublicationType")}
    title = text(art.find("ArticleTitle")) or text(art.find("VernacularTitle"))
    return {
        "pmid": text(cit.find("PMID")),
        "titre": title.rstrip("."),
        "revue": text(art.find("Journal/Title")),
        "revue_abr": text(art.find("Journal/ISOAbbreviation")),
        "date": article_date(article),
        # each kept author: [name, member id or "", position in the full list] (the page marks the gaps with "...")
        "auteurs": [[a["nom"], a["membre"], i] for i, a in kept],
        "n_auteurs": len(authors),
        "membres": member_ids,
        "doi": ids.get("doi", ""),
        "type": kind(types),
        "unite": unit,
        "retire": "Retracted Publication" in types,
    }


def fetch(pmids, members, by_name):
    """Download and parse every PMID, BATCH at a time."""
    out = {}
    for start in range(0, len(pmids), BATCH):
        chunk = pmids[start:start + BATCH]
        xml = request("efetch.fcgi", {"db": "pubmed", "retmode": "xml", "id": ",".join(chunk)}, post=True)
        for article in ET.fromstring(xml).findall("PubmedArticle"):
            item = parse(article, members, by_name)
            out[item["pmid"]] = item
        print("  fetched %d / %d" % (min(start + BATCH, len(pmids)), len(pmids)))
    missing = set(pmids) - set(out)
    if missing:
        raise RuntimeError("%d records not returned, e.g. %s" % (len(missing), sorted(missing)[:3]))
    return out


def previous_count():
    try:
        with open(OUT, encoding="utf-8") as fh:
            return len(json.load(fh)["articles"])
    except (OSError, ValueError, KeyError):
        return 0


def main():
    members, by_name = load_members()
    teams, queries = {}, {}
    try:
        for n in TEAMS:
            orcids = sorted(o for o, m in members.items() if m["equipe"] == n)
            if not orcids:
                continue
            queries[n] = " OR ".join("%s[auid]" % o for o in orcids)
            for pmid in search(queries[n]):
                teams.setdefault(pmid, []).append(int(n))
            print("team %s: %d ORCID, %d papers so far in total" % (n, len(orcids), len(teams)))
        records = fetch(sorted(teams, key=int), members, by_name)
    except Exception as e:  # keep the previous file
        print("publications NOT updated (%s); previous file kept" % e)
        return 0
    old = previous_count()
    if len(records) < MIN_KEEP_RATIO * old:
        print("publications NOT updated: %d papers now against %d before; previous file kept" % (len(records), old))
        return 0
    articles = []
    for pmid, item in records.items():
        item["equipes"] = sorted(teams[pmid])
        articles.append(item)
    articles.sort(key=lambda a: (a["date"], a["pmid"]), reverse=True)
    used = {m for a in articles for m in a["membres"]}
    everyone = {m["id"]: m for ms in by_name.values() for m in ms}
    data = {
        "mis_a_jour": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "source": "PubMed (NCBI E-utilities), recherche sur les ORCID des membres actuels de chaque équipe",
        "requetes": queries,
        # spelled as in the unit directory (family name in capitals there), sorted by family name
        "membres": {m["id"]: {"nom": m["nom_dir"], "prenom": m["prenom_dir"], "equipe": int(m["equipe"])}
                    for m in sorted(everyone.values(), key=lambda m: (fold(m["nom_dir"]), fold(m["prenom_dir"])))
                    if m["id"] in used},
        "articles": articles,
    }
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
    per_team = {n: sum(int(n) in a["equipes"] for a in articles) for n in queries}
    print("publications: %d papers (per team %s), %d with a UMR-S 1144 affiliation, %d KB"
          % (len(articles), per_team, sum(a["unite"] for a in articles), os.path.getsize(OUT) // 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
