"""Propose 'featured publications' for each team (one-off, run on a computer, never in CI).

Method (documented in the report, the choice stays editorial and is validated by the team leads in /admin):
  1. Europe PMC: articles 2021 onwards whose affiliations mention the unit (1144 under its usual spellings).
  2. Team: the FIRST or LAST author must be a member of the team AND that author's own affiliation must
     mention 1144 (or the ORCID given by Europe PMC must be the member's ORCID). Name alone is not enough.
  3. Journal metric: OpenAlex '2yr_mean_citedness' of the journal (open proxy of a two-year impact factor;
     the Clarivate Journal Impact Factor is proprietary and is NOT used or shown).
  4. Reuse: only articles whose licence on Europe PMC is Creative Commons (figure shown whole, with credit).

Output: .reports/publications_phares_candidats.csv (all candidates, reusable or not) and a JSON for step 2.
Usage (repo root): python -I -X utf8 scripts/candidats_publications_phares.py
"""
import csv
import glob
import json
import os
import re
import time
import unicodedata
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, ".reports")
YEAR_FROM = 2021
UA = {"User-Agent": "umrs1144-site-build/1.0"}
AFF_QUERY = ('(AFF:"1144" OR AFF:"U1144" OR AFF:"UMR-S1144" OR AFF:"UMRS1144" OR AFF:"UMR-S 1144" '
             'OR AFF:"UMR S 1144" OR AFF:"U 1144" OR AFF:"UMR1144" OR AFF:"UMR 1144")')
AFF_RE = re.compile(r"(?<!\d)1144(?!\d)")


def get_json(url, tries=3):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except Exception as e:  # network hiccup: retry, then give up loudly
            if k == tries - 1:
                raise
            time.sleep(2 + 3 * k)


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z ]+", " ", s.replace("-", " ")).split()


def load_members():
    out = []
    for p in glob.glob(os.path.join(ROOT, "content", "membres", "*.json")):
        m = json.load(open(p, encoding="utf-8"))
        if m.get("equipe"):
            out.append(m)
    return out


def europepmc_search():
    """All unit articles since YEAR_FROM (core result: authors with affiliations, licence, journal ISSN)."""
    q = "%s AND PUB_YEAR:[%d TO 2026] AND SRC:MED" % (AFF_QUERY, YEAR_FROM)
    cursor, rows = "*", []
    while True:
        url = ("https://www.ebi.ac.uk/europepmc/webservices/rest/search?" +
               urllib.parse.urlencode({"query": q, "resultType": "core", "pageSize": 500, "format": "json",
                                       "cursorMark": cursor}))
        d = get_json(url)
        rows += d.get("resultList", {}).get("result", [])
        nxt = d.get("nextCursorMark")
        if not nxt or nxt == cursor or not d.get("resultList", {}).get("result"):
            break
        cursor = nxt
    return rows


def author_affils(a):
    affs = [x.get("affiliation", "") for x in (a.get("authorAffiliationDetailsList") or {}).get("authorAffiliation", [])]
    return " | ".join(affs)


def match_member(a, members):
    """Member matching this Europe PMC author by ORCID, or by surname + first initial with a 1144 affiliation."""
    orcid = ((a.get("authorId") or {}).get("value") or "") if (a.get("authorId") or {}).get("type") == "ORCID" else ""
    if orcid:
        for m in members:
            if m.get("orcid") and m["orcid"].endswith(orcid[-19:]):
                return m, "ORCID"
    last = norm(a.get("lastName"))
    first = norm(a.get("firstName") or a.get("initials"))
    if not last or not AFF_RE.search(author_affils(a)):
        return None, ""
    hits = [m for m in members if set(last) <= set(norm(m["nom"])) and first and norm(m["prenom"])
            and norm(m["prenom"])[0][0] == first[0][0]]
    if len(hits) == 1:
        return hits[0], "nom + affiliation 1144"
    return None, ""


SOURCE_CACHE = {}


def journal_metric(issns):
    for issn in issns:
        if not issn:
            continue
        if issn not in SOURCE_CACHE:
            try:
                d = get_json("https://api.openalex.org/sources/issn:" + issn)
                SOURCE_CACHE[issn] = (d.get("summary_stats") or {}).get("2yr_mean_citedness"), d.get("display_name")
            except Exception:
                SOURCE_CACHE[issn] = (None, None)
            time.sleep(0.15)
        if SOURCE_CACHE[issn][0] is not None:
            return SOURCE_CACHE[issn]
    return None, None


def main():
    members = load_members()
    arts = europepmc_search()
    print("Europe PMC articles:", len(arts))
    rows = []
    for r in arts:
        authors = (r.get("authorList") or {}).get("author", [])
        authors = [a for a in authors if a.get("lastName")]
        if not authors:
            continue
        ends = [("premier", authors[0])] + ([("dernier", authors[-1])] if len(authors) > 1 else [])
        teams = {}
        for pos, a in ends:
            m, how = match_member(a, members)
            if m:
                teams.setdefault(m["equipe"], []).append("%s %s (%s auteur, %s)" % (m["prenom"], m["nom"], pos, how))
        if not teams:
            continue
        ji = r.get("journalInfo") or {}
        j = ji.get("journal") or {}
        metric, oa_name = journal_metric([j.get("issn"), j.get("essn")])
        lic = (r.get("license") or "").lower()
        for team, who in teams.items():
            rows.append({
                "equipe": team, "metrique_openalex_2ans": round(metric, 2) if metric is not None else "",
                "revue": j.get("title") or oa_name or "", "annee": r.get("pubYear"), "titre": r.get("title", "").rstrip("."),
                "pmid": r.get("pmid", ""), "pmcid": r.get("pmcid", ""), "doi": r.get("doi", ""),
                "licence": lic, "reutilisable": "oui" if lic.startswith("cc") and r.get("pmcid") else "non",
                "auteurs_membres": "; ".join(who), "n_auteurs": len(authors),
                "auteurs": ", ".join("%s %s" % (a.get("lastName", ""), a.get("initials", "")) for a in authors),
                "resume": re.sub(r"<[^>]+>", "", r.get("abstractText", "") or ""),
            })
    rows.sort(key=lambda x: (x["equipe"], -(x["metrique_openalex_2ans"] or 0)))
    os.makedirs(OUT_DIR, exist_ok=True)
    keys = [k for k in rows[0] if k != "resume"]
    with open(os.path.join(OUT_DIR, "publications_phares_candidats.csv"), "w", encoding="utf-8-sig", newline="") as fh:
        w = csv.DictWriter(fh, keys, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)
    json.dump(rows, open(os.path.join(OUT_DIR, "publications_phares_candidats.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    for team in sorted({x["equipe"] for x in rows}):
        sub = [x for x in rows if x["equipe"] == team]
        print("\n=== Équipe %s : %d articles (%d réutilisables)" % (team, len(sub), sum(x["reutilisable"] == "oui" for x in sub)))
        for x in sub[:12]:
            print("  %5s  %-4s %-9s %s | %s | %s | %s" % (x["metrique_openalex_2ans"], x["annee"], x["licence"][:9] or "-",
                                                     x["revue"][:28], x["titre"][:70], x["pmcid"], x["auteurs_membres"][:60]))


if __name__ == "__main__":
    main()
