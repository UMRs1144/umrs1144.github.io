"""Import the unit's member spreadsheet (xlsx) into data/membres.csv, the single source
used by scripts/build_site.py to generate the directory (membres.html) and team lists.

Usage:  python scripts/import_membres.py "<path to the .xlsx>"
Needs:  openpyxl (pip install openpyxl)

Rules (deliberate, see README):
  * e-mail addresses and the "evidence" hyperlinks of the spreadsheet are NOT imported
    (the repository is public); work sites marked "à confirmer" are left empty;
  * names and grades are copied exactly as written in the spreadsheet;
  * CORRECTIONS lists the only changes, each with its verification source;
  * EXTRA adds people shown on the previous site but absent from the spreadsheet;
  * FONCTIONS adds roles taken from the previous site (direction, team co-direction,
    collective tasks). Edit data/membres.csv by hand afterwards if needed.
"""
import csv
import os
import re
import sys
import unicodedata

import openpyxl

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "data", "membres.csv")
FIELDS = ["id", "prenom", "nom", "grade", "equipe", "permanent", "fonction", "orcid", "site"]
# The CSV is public: no e-mail, no raw employment code, no internal note.
# "permanent" = oui for the *_tit employment types of the spreadsheet, non for *_aut, empty if unknown.

# ORCID corrections, verified on 30/11/2026 (registry name at pub.orcid.org, and PubMed feeds)
CORRECTIONS = {
    ("CHASSEIGNEAUX", "Stéphanie"): ("0000-0003-2859-371X",
        "ORCID corrigé : la feuille contenait un identifiant ResearcherID (A-4291-2017) ; "
        "ORCID confirmé par le registre ORCID et par le flux PubMed de l'équipe 3"),
    ("TAGHI", "Méryam"): ("0000-0001-7543-0409",
        "ORCID absent de la colonne ORCID mais présent dans le lien de la feuille ; confirmé par le registre ORCID"),
}
# People shown on the previous site, absent from the spreadsheet
EXTRA = [
    # absent from the 2026 spreadsheet, shown on the previous site (unite.html): to be confirmed by the unit
    dict(prenom="Ariane", nom="TERSAC", grade="", equipe="", permanent="", fonction="Gestion", orcid="", site=""),
]
# Roles from the previous site (unite.html, contact.html and team pages)
FONCTIONS = {
    ("DECLEVES", "Xavier"): "Directeur de l'unité ; co-direction de l'équipe 3",
    ("MARIE-CLAIRE", "Cynthia"): "Directrice adjointe de l'unité ; co-direction de l'équipe 1",
    ("BELLIVIER", "Frank"): "Co-direction de l'équipe 1",
    ("MEGARBANE", "Bruno"): "Co-direction de l'équipe 2",
    ("BENTURQUIA", "Nadia"): "Co-direction de l'équipe 2",
    ("CISTERNINO", "Salvatore"): "Co-direction de l'équipe 3",
    ("HO-TIN-NOE", "Benoit"): "Co-direction de l'équipe 4",
    ("MAZIGHI", "Mikael"): "Co-direction de l'équipe 4",
    ("TAGHI", "Méryam"): "Gestion",
    ("COCHOIS-GUEGAN", "Véronique"): "Prévention et assurance qualité",
    ("PALMIER", "Bruno"): "Prévention et assurance qualité",
    ("AUVITY", "Sylvain"): "Radioprotection (PCR)",
    ("CHASSEIGNEAUX", "Stéphanie"): "Responsable du laboratoire L2",
    ("PRINCE", "Nathalie"): "Correspondante formation",
}
ORCID_RE = re.compile(r"^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$")


def slug(*parts):
    s = unicodedata.normalize("NFKD", " ".join(parts)).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def clean(v):
    return re.sub(r"\s+", " ", str(v)).strip() if v is not None else ""


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    ws = openpyxl.load_workbook(sys.argv[1]).worksheets[0]
    head = [clean(c.value) for c in ws[1]]
    col = lambda name: next(i for i, h in enumerate(head) if h.lower().startswith(name))
    i_type, i_nom, i_pre, i_grade = col("type"), col("nom"), col("prénom"), col("corps")
    i_eq, i_orcid, i_site = col("n° de l'équipe"), col("numéro orcid"), col("site")
    rows = []
    for r in ws.iter_rows(min_row=2, values_only=True):
        nom, prenom = clean(r[i_nom]), clean(r[i_pre])
        if not nom:
            continue
        key = (nom, prenom)
        orcid = clean(r[i_orcid]).upper()
        remarque = ""
        if key in CORRECTIONS:
            orcid, remarque = CORRECTIONS[key]
        elif orcid and not ORCID_RE.match(orcid):
            remarque = "Valeur de la colonne ORCID non conforme (%s), non publiée" % orcid
            orcid = ""
        site = clean(r[i_site])
        if "confirmer" in site.lower():
            site = ""
        t = clean(r[i_type])
        permanent = "oui" if t.endswith("_tit") else ("non" if t.endswith("_aut") else "")
        if remarque:
            print("NOTE %s %s: %s" % (prenom, nom, remarque))   # shown to the person running the import only
        rows.append(dict(prenom=prenom, nom=nom, grade=clean(r[i_grade]), equipe=clean(r[i_eq]),
                         permanent=permanent, fonction=FONCTIONS.get(key, ""), orcid=orcid, site=site))
    rows += EXTRA
    for m in rows:
        m["id"] = slug(m["prenom"], m["nom"])
    rows.sort(key=lambda m: (slug(m["nom"]), slug(m["prenom"])))
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    per_team = {}
    for m in rows:
        per_team[m["equipe"] or "-"] = per_team.get(m["equipe"] or "-", 0) + 1
    print("%d members written to %s" % (len(rows), os.path.relpath(OUT, ROOT)))
    print("per team:", dict(sorted(per_team.items())), "| with ORCID:", sum(bool(m["orcid"]) for m in rows))
    missing = [k for k in FONCTIONS if k not in {(m["nom"], m["prenom"]) for m in rows}]
    if missing:
        print("WARNING roles for unknown people:", missing)


if __name__ == "__main__":
    main()
