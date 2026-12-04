"""Download the unit's theses (in progress and defended) from theses.fr, the official French
thesis registry (ABES), into assets/data/theses-unite.json.

Usage:  python scripts/fetch_theses.py
Runs in GitHub Actions before each publication and once a day (like the PubMed feeds).
A thesis is kept when its research partner (laboratory) is the unit, under any of its names.
If theses.fr does not answer, the previous file is kept unchanged. Standard library only.
"""
from build_site import load_members
from thesis_affiliation import ThesisDirectory

import json
import os
import re
import sys
import tempfile
import time
import unicodedata
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
OUT = os.path.join(ROOT, "assets", "data", "theses-unite.json")
API = "https://theses.fr/api/v1/theses/recherche/?"
QUERIES = ["UMR-S 1144", "UMR 1144", "U1144", "Optimisation thérapeutique en neuropsychopharmacologie",
           "Optimisation thérapeutique en neuropharmacologie", "Variabilité de réponse aux psychotropes"]
UNIT_RE = re.compile(r"1144|optimisation th[ée]rapeutique en neuro|variabilit[ée] de r[ée]ponse aux psychotropes", re.I)


def search(q):
    offset = 0
    while True:
        url = API + urllib.parse.urlencode({"q": q, "debut": offset, "nombre": 300})
        req = urllib.request.Request(url, headers={"User-Agent": "umrs1144-site/1.0", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as response:
            page = json.load(response)
        rows = page["theses"]
        if not isinstance(rows, list) or not isinstance(page["totalHits"], int):
            raise ValueError("unexpected theses.fr response")
        yield from rows
        offset += len(rows)
        if offset >= page["totalHits"]:
            return
        if not rows:
            raise ValueError("incomplete theses.fr response")


def iso(d):
    """theses.fr dates are DD/MM/YYYY."""
    m = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", d or "")
    return "%s-%s-%s" % (m.group(3), m.group(2), m.group(1)) if m else ""


def normalized_author(name):
    words = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    return " ".join(re.findall(r"[a-z]+", words))


def main():
    found = {}
    try:
        for q in QUERIES:
            for t in search(q):
                if any(UNIT_RE.search(p.get("nom") or "") for p in t.get("partenairesDeRecherche", [])):
                    found[t.get("nnt") or t.get("id")] = t
            time.sleep(0.5)
        if not found:
            raise ValueError("no thesis returned")
    except Exception as e:
        print("theses.fr NOT updated (%s); previous file kept" % e, file=sys.stderr)
        return 1
    # A research-partner match can include students whose unit affiliation is under review.
    with open(os.path.join(ROOT, "content", "theses-en-attente.json"), encoding="utf-8") as fh:
        held = json.load(fh)
    held_authors = {normalized_author(name) for name in held.values()}
    theses = []
    for key, t in found.items():
        a = (t.get("auteurs") or [{}])[0]
        name = " ".join((a.get("prenom") or "", a.get("nom") or ""))
        if key in held or t.get("id") in held or normalized_author(name) in held_authors:
            continue
        theses.append({
            "id": key,
            "prenom": (a.get("prenom") or "").strip(" -"),
            "nom": (a.get("nom") or "").strip(),
            "statut": "en cours" if t.get("status") == "enCours" else "soutenue",
            "inscription": iso(t.get("datePremiereInscriptionDoctorat")),
            "soutenance": iso(t.get("dateSoutenance")),
            "titre": (t.get("titrePrincipal") or "").strip(),
            "directeurs": [{"prenom": (d.get("prenom") or "").strip(), "nom": (d.get("nom") or "").strip()}
                           for d in t.get("directeurs", [])],
            "etablissement": t.get("etabSoutenanceN") or "",
            "url": "https://theses.fr/%s" % key,
        })
    directory = ThesisDirectory(load_members())
    theses = [t for t in theses if directory.team(t)]
    theses.sort(key=lambda t: (t["soutenance"] or t["inscription"]), reverse=True)
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as fh:
            previous = json.load(fh)["theses"]
        if sorted(previous, key=lambda t: t["id"]) == sorted(theses, key=lambda t: t["id"]):
            print("theses.fr: %d theses verified, no changes" % len(theses))
            return 0
    data = {"source": "theses.fr (ABES)", "mis_a_jour": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%MZ"), "theses": theses}
    with tempfile.TemporaryDirectory(dir=os.path.dirname(OUT)) as temp_dir:
        candidate = os.path.join(temp_dir, "theses.json")
        with open(candidate, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
        os.replace(candidate, OUT)
    print("theses.fr: %d theses (%d in progress, %d defended)"
          % (len(theses), sum(t["statut"] == "en cours" for t in theses), sum(t["statut"] == "soutenue" for t in theses)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
