"""Merge the unit's member spreadsheet (xlsx) into content/membres/ (one JSON file per member).

Usage:  python scripts/import_membres.py "<path to the .xlsx>"
Needs:  openpyxl (pip install openpyxl)

Since the administration interface (/admin) exists, content/membres/ is the reference:
  * a person of the spreadsheet who already has a file: only the fields that come from the
    spreadsheet are updated (prénom, nom, grade, équipe, catégorie, ORCID, lieu de travail);
    the role ("fonction") and anything edited in /admin are kept;
  * a person who has no file yet: a new file is created;
  * nothing is ever deleted: people absent from the spreadsheet are listed at the end,
    to be removed in /admin if they have left the unit.
Privacy (the repository is public): the unit decided on 30/11/2026 to publish professional
e-mail addresses (shown on the member pages through a "Contacter" button, assembled in the
browser so that page-reading robots do not see them). The spreadsheet's links and the values
marked "à confirmer" are never imported.
CORRECTIONS lists the only changes made to the spreadsheet, each with its verification.
"""
import json
import os
import re
import sys
import unicodedata

from grades import public_grade

import openpyxl

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "content", "membres")

# ORCID corrections, verified on 30/11/2026 (registry name at pub.orcid.org, PubMed feeds)
CORRECTIONS = {
    ("CHASSEIGNEAUX", "Stéphanie"): "0000-0003-2859-371X",   # sheet had a ResearcherID; registry + team 3 feed
    ("TAGHI", "Méryam"): "0000-0001-7543-0409",              # only present in a link of the sheet; registry
}
ORCID_RE = re.compile(r"^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$")


def slug(*parts):
    s = unicodedata.normalize("NFKD", " ".join(parts)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def clean(v):
    return re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""


def category(employment, grade):
    if grade.lower() == "postdoc":
        return "postdoc"
    if employment.endswith("_tit"):
        return "permanent"
    if employment.endswith("_aut"):
        return "non-permanent"
    return ""


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ws = openpyxl.load_workbook(sys.argv[1]).worksheets[0]
    head = [clean(c.value) for c in ws[1]]
    col = lambda name: next(i for i, h in enumerate(head) if h.lower().startswith(name))
    i_type, i_nom, i_pre, i_grade = col("type"), col("nom"), col("prénom"), col("corps")
    i_eq, i_orcid, i_site = col("n° de l'équipe"), col("numéro orcid"), col("site")
    i_mail = col("adresse e-mail")
    os.makedirs(OUT, exist_ok=True)
    seen, created, updated = set(), [], []
    for r in ws.iter_rows(min_row=2, values_only=True):
        nom, prenom = clean(r[i_nom]), clean(r[i_pre])
        if not nom:
            continue
        orcid = CORRECTIONS.get((nom, prenom), clean(r[i_orcid]).upper())
        if orcid and not ORCID_RE.match(orcid):
            print("NOTE %s %s : colonne ORCID non conforme (%s), non importée" % (prenom, nom, orcid))
            orcid = ""
        site = clean(r[i_site])
        site = "" if "confirmer" in site.lower() else site
        grade = public_grade(clean(r[i_grade]))
        email = clean(r[i_mail]).lower()
        email = email if re.fullmatch(r"[^@\s]+@[^@\s]+\.[a-z]{2,}", email) else ""
        sheet = dict(prenom=prenom, nom=nom, grade=grade, equipe=clean(r[i_eq]),
                     categorie=category(clean(r[i_type]), grade), orcid=orcid, site=site, email=email)
        sid = slug(prenom, nom)
        seen.add(sid)
        path = os.path.join(OUT, sid + ".json")
        entry = json.load(open(path, encoding="utf-8")) if os.path.exists(path) else {}
        before = dict(entry)
        merged = dict(entry)
        merged.update(sheet)
        merged.setdefault("fonction", "")
        if merged != before:
            (updated if before else created).append(sid)
            with open(path, "w", encoding="utf-8", newline="\n") as fh:
                json.dump(merged, fh, ensure_ascii=False, indent=2)
                fh.write("\n")
    others = sorted(os.path.splitext(f)[0] for f in os.listdir(OUT)
                    if f.endswith(".json") and os.path.splitext(f)[0] not in seen)
    print("created: %d %s" % (len(created), created))
    print("updated: %d %s" % (len(updated), updated))
    print("not in the spreadsheet (kept; remove in /admin if they have left): %d %s" % (len(others), others))
    print("Then run: python scripts/build_site.py")


if __name__ == "__main__":
    main()
