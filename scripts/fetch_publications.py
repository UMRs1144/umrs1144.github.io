"""Build the complete publication list of the five teams (assets/data/pubmed.json),
merged with the ORCID bibliographies by publication_catalog.py.

Usage:  python scripts/fetch_publications.py
Runs in GitHub Actions before each publication and once a day (.github/workflows/pages.yml).
Standard library only.

Method:
  1. for each team, a PubMed search on the ORCID identifiers of its current members
     (content/membres/*.json, fields "equipe" and "orcid"): "<orcid>[auid] OR ...";
     checked on 2026-12-03: every item of the five team feeds is in these searches;
  2. include curated collaborations and the existing team 2 archive by PMID;
  3. every record found is downloaded once (E-utilities efetch, XML) and reduced to what the page shows:
     title, journal, date, authors, DOI, publication type, unit members among the authors,
     and whether an author affiliation mentions the unit (UMR-S 1144).

Unit members among the authors: by ORCID when PubMed has one on the author, otherwise by name (same family name
and same first name as in the unit directory; a family name of 3 letters or less needs the full first name).
These matches link member pages and feed the member filter. Curated records also list the teams of their matched authors.

Known limits, stated on the page: the ORCID searches and curated supplement have incomplete coverage,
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
OUT = os.path.join(ROOT, "assets", "data", "pubmed.json")
EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/"
TOOL = "umrs1144-site"            # NCBI asks automated clients to name themselves (no e-mail sent)
PAUSE = 0.4                       # seconds between requests (NCBI: at most 3 per second without a key)
BATCH = 200                       # records per efetch request
MAX_AUTHORS = 10                  # authors stored per paper (plus the last one); members are always kept
MIN_KEEP_RATIO = 0.5              # refuse a new list shorter than half the previous one
TEAMS = ["1", "2", "3", "4", "5"]

# Team 1 × team 5: PubMed bylines checked against the current directory and author affiliations.
VERIFIED_PMIDS = {
    "27357952", "29966201", "31203140", "31428832", "32370984", "33486797",
    "34785043", "34867507", "35846663", "36301211", "39053904", "42070965",
    # Elisa Rossi: U1144 affiliation, ORCID titles and Brescia pathology coauthors.
    "41552756", "19035275", "19047975", "23888072", "27994708",
}
# Publications already indexed for team 2 when Dominique Vodovar and Minh Lê left its directory.
# Refresh these notices by PMID while querying only the current staff's ORCIDs for new publications.
TEAM_2_ARCHIVE = {
    "30421447", "30815916", "30817297", "30856007", "31378954", "32345310",
    "32353167", "32374049", "32483848", "32868327", "32958709", "32988815",
    "32998294", "33226502", "33855355", "33926038", "34030501", "34080503",
    "34085309", "34151361", "34174100", "34219592", "34651526", "34792155",
    "35179098", "35311427", "35400302", "36297366", "36683308", "37148295",
    "37254601", "37602480", "37955599", "38285021", "38912890", "39651561",
    "39869157", "40142147", "40155064", "40387888", "40583997", "40630328",
    "40654115", "40689486", "40719410", "40783797", "40820336", "41222651",
    "41403238", "41636826", "42170807", "42340273", "42841932",
}
# Exact published names, including a reversed surname and two directory spelling variants.
# PMID 42070965 gives all three bylines and their U1144 affiliations.
BYLINE_ALIASES = {
    ("elodie", "bouaziz amar"): "elodie-amar-bouaziz",
    ("frank", "questel"): "franck-questel",
    ("alexandra", "dereux"): "alexandra-dereux",
}
SOURCE = "PubMed (NCBI E-utilities), recherches ORCID et notices complémentaires vérifiées"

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


def article_date(art):
    """Prefer the journal issue, then online publication. Keep the precision reported."""
    for path in ("Journal/JournalIssue/PubDate", "ArticleDate"):
        node = art.find("MedlineCitation/Article/" + path)
        if node is None:
            continue
        year, month, day = (node.findtext(key) or "" for key in ("Year", "Month", "Day"))
        if not year:
            match = re.match(r"(\d{4})\s*([A-Za-z]{3})?", node.findtext("MedlineDate") or "")
            if not match:
                continue
            year, month = match[1], match[2] or ""
        number = int(month) if month.isdigit() else MONTHS.get(month[:3].lower())
        if not number:
            return year
        return f"{year}-{number:02d}" + (f"-{int(day):02d}" if day.isdigit() else "")
    return ""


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
    """Index team members by ORCID, family-name token, and verified byline alias."""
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
    by_id = {m["id"]: m for rows in by_name.values() for m in rows}
    aliases = {name: by_id[member_id] for name, member_id in BYLINE_ALIASES.items() if member_id in by_id}
    return by_orcid, by_name, aliases


def by_name_match(fore, last, by_name, aliases):
    """The member an author is, by name, or None. Family name: the author's last name is the member's family name
    or one part of it (Labat in Labat-Deveaux). First name: the same first word, or the same initial when PubMed
    gives initials only and the family name is longer than 3 letters."""
    last_f, fore_f = fold(last), fold(fore)
    if not last_f or not fore_f:
        return None
    if (fore_f, last_f) in aliases:
        return aliases[(fore_f, last_f)]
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


def display_title(title, pmid="", doi=""):
    """PubMed and the publisher include an erroneous prefix on this one paper."""
    if str(pmid) == "43166655" or doi.lower() == "10.1182/bloodadvances.2026023051":
        return title.removeprefix("Ψ").lstrip()
    return title


def parse(article, members, by_name, aliases):
    """One <PubmedArticle> -> the dict stored in pubmed.json."""
    cit = article.find("MedlineCitation")
    art = cit.find("Article")
    authors, member_ids, verified = [], [], {}
    unit = any(UNIT_RE.search(text(f)) for f in art.findall("AuthorList/Author/AffiliationInfo/Affiliation"))
    for a in art.findall("AuthorList/Author"):
        name = text(a.find("CollectiveName")) or " ".join(filter(None, [a.findtext("ForeName"), a.findtext("LastName")]))
        name = re.sub(r"(?i)\.?\s*electronic address:.*", "", name)
        orcid = next((orcid_norm(i.text) for i in a.findall("Identifier") if i.get("Source") == "ORCID"), "")
        member = members.get(orcid) if orcid else (
            by_name_match(a.findtext("ForeName"), a.findtext("LastName"), by_name, aliases) if unit else None)
        if orcid:
            verified[name] = orcid
        if member and member["id"] not in member_ids:
            member_ids.append(member["id"])
        authors.append({"nom": name, "membre": member["id"] if member else ""})
    pmid = text(cit.find("PMID"))
    kept = [(i, a) for i, a in enumerate(authors) if i < MAX_AUTHORS or i == len(authors) - 1 or a["membre"] or pmid in TEAM_2_ARCHIVE]
    ids = {i.get("IdType"): (i.text or "").strip() for i in article.findall("PubmedData/ArticleIdList/ArticleId")}
    types = {text(t) for t in art.findall("PublicationTypeList/PublicationType")}
    title = text(art.find("ArticleTitle")) or text(art.find("VernacularTitle"))
    return {
        "pmid": pmid,
        "pmcid": ids.get("pmc", ""),
        "orcid_auteurs": verified,
        "titre": display_title(title.rstrip("."), pmid),
        "revue": text(art.find("Journal/Title")),
        "revue_abr": text(art.find("Journal/ISOAbbreviation")),
        "date": article_date(article),
        "volume": text(art.find("Journal/JournalIssue/Volume")),
        "numero": text(art.find("Journal/JournalIssue/Issue")),
        "pages": text(art.find("Pagination/MedlinePgn")),
        # each kept author: [name, member id or "", position in the full list] (the page marks the gaps with "...")
        "auteurs": [[a["nom"], a["membre"], i] for i, a in kept],
        "n_auteurs": len(authors),
        "membres": member_ids,
        "doi": ids.get("doi", ""),
        "type": kind(types),
        "unite": unit,
        "retire": "Retracted Publication" in types,
    }


def fetch(pmids, members, by_name, aliases):
    """Download and parse every PMID, BATCH at a time."""
    out = {}
    for start in range(0, len(pmids), BATCH):
        chunk = pmids[start:start + BATCH]
        xml = request("efetch.fcgi", {"db": "pubmed", "retmode": "xml", "id": ",".join(chunk)}, post=True)
        for article in ET.fromstring(xml).findall("PubmedArticle"):
            item = parse(article, members, by_name, aliases)
            out[item["pmid"]] = item
        print("  fetched %d / %d" % (min(start + BATCH, len(pmids)), len(pmids)))
    missing = set(pmids) - set(out)
    if missing:
        raise RuntimeError("%d records not returned, e.g. %s" % (len(missing), sorted(missing)[:3]))
    return out


def profile_only_dois():
    """Editorial exceptions remain in author bibliographies, even after reindexing."""
    with open(os.path.join(ROOT, "content", "publications-doi.json"), encoding="utf-8") as fh:
        return {row["doi"].casefold() for row in json.load(fh) if row.get("profil_uniquement")}


def ajouter_notices_doi(articles, membres):
    """Complément éditorial pour les publications absentes de la recherche PubMed."""
    par_doi = {a["doi"].casefold(): a for a in articles if a["doi"]}
    with open(os.path.join(ROOT, "content", "publications-doi.json"), encoding="utf-8") as fh:
        for notice in json.load(fh):
            ids = [aid for _, aid, _ in notice["auteurs"] if aid]
            equipes = {int(membres[aid]["equipe"]) for aid in ids}
            if notice.get("profil_uniquement"):
                equipes.clear()
            existante = par_doi.get(notice["doi"].casefold())
            if existante is not None:
                if notice.get("profil_uniquement"):
                    existante["profil_uniquement"] = True
                    existante["equipes"] = []
                else:
                    existante["equipes"] = sorted(equipes.union(existante["equipes"]))
                existante["membres"] = sorted(set(ids).union(existante["membres"]))
                continue
            article = dict(notice, pmid="", revue_abr="", n_auteurs=len(notice["auteurs"]),
                           membres=ids, type="article", unite=None, retire=False, equipes=sorted(equipes))
            articles.append(article)
            par_doi[notice["doi"].casefold()] = article


def previous_count():
    try:
        with open(OUT, encoding="utf-8") as fh:
            return len(json.load(fh)["articles"])
    except (OSError, ValueError, KeyError):
        return 0


def main():
    members, by_name, aliases = load_members()
    teams = {pmid: [2] for pmid in TEAM_2_ARCHIVE}
    queries = {}
    try:
        for n in TEAMS:
            orcids = sorted(o for o, m in members.items() if m["equipe"] == n)
            if not orcids:
                continue
            queries[n] = " OR ".join("%s[auid]" % o for o in orcids)
            for pmid in search(queries[n]):
                teams.setdefault(pmid, []).append(int(n))
            print("team %s: %d ORCID, %d papers so far in total" % (n, len(orcids), len(teams)))
        records = fetch(sorted(set(teams) | VERIFIED_PMIDS, key=int), members, by_name, aliases)
    except Exception as e:  # keep the previous file
        print("publications NOT updated (%s); previous file kept" % e)
        return 0
    old = previous_count()
    if len(records) < MIN_KEEP_RATIO * old:
        print("publications NOT updated: %d papers now against %d before; previous file kept" % (len(records), old))
        return 0
    articles = []
    everyone = {m["id"]: m for ms in by_name.values() for m in ms}
    for pmid, item in records.items():
        team_ids = set(teams.get(pmid, []))
        if pmid in VERIFIED_PMIDS:
            team_ids.update(int(everyone[mid]["equipe"]) for mid in item["membres"])
        item["equipes"] = sorted(team_ids)
        articles.append(item)
    ajouter_notices_doi(articles, everyone)
    articles.sort(key=lambda a: (a["date"], a["pmid"]), reverse=True)
    used = {m for a in articles for m in a["membres"]}
    data = {
        "mis_a_jour": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "source": SOURCE,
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
          % (len(articles), per_team, sum(bool(a["unite"]) for a in articles), os.path.getsize(OUT) // 1024))
    return 0


if __name__ == "__main__":
    sys.exit(main())
